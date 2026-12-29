import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import type { RegisterDto } from './dto/register.dto.js';
import { User } from '../generated/prisma/client.js';
import { LoginDto } from './dto/login.dto.js';
import type { RefreshDto } from './dto/refresh.dto.js';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import type { TokenDto } from './dto/token.dto.js';
import { MailService } from '../mail/mail.service.js';
import type { Db } from '../outbox/outbox.service.js';

type UserRow = User & {
    interests: string[];
    hostedClubId: string | null;
}

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_PASSWORD_TTL_MS = 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
    constructor (
        private readonly prisma: PrismaService,
        private readonly jwt: JwtService,
        private readonly mail: MailService,
    ) {}

    async register({name, email, password, interests}: RegisterDto) {
        const passwordHash = await bcrypt.hash(password, 10);

        const user = await this.prisma.$transaction<User>(async (tx) => {
            const rows = await tx.$queryRaw<User[]>`
                INSERT INTO "User" (id, name, email, "passwordHash")
                VALUES (gen_random_uuid(), ${name}, ${email.toLowerCase()}, ${passwordHash})
                ON CONFLICT(email) DO NOTHING
                RETURNING id, name, email, city, "avatarUrl"
            `

            const row = rows[0];

            if (!row) throw new ConflictException('this email is already registered')

            await tx.$executeRaw`
                INSERT INTO "_InterestToUser" ("A", "B")
                SELECT id, ${row.id} FROM "Interest"
                WHERE name = ANY(${interests})
            `

            await this.sendVerificationEmail(row.id, email.toLowerCase(), tx);

            return row
        })

        const tokens = await this.issueTokens(user.id);

        return {
            ...tokens,
            user: { ...user, interests, role: 'user', hostedClubId: null }
        }
    }

    async login({ email, password}: LoginDto) {
        const rows = await this.prisma.$queryRaw<UserRow[]>`
            SELECT u.id, u.name, u.email, u."passwordHash", u.city, u."avatarUrl",
                ARRAY(SELECT i.name FROM "_InterestToUser" iu
                    JOIN "Interest" i ON i.id = iu."A"
                    WHERE iu."B" = u.id ORDER BY i.name) AS interests,
                    c.id AS "hostedClubId"
                FROM "User" u
                LEFT JOIN "Club" c ON c."hostId" = u.id
                WHERE u.email = ${email.toLowerCase()}
            `
        const row = rows[0];

        // A Telegram user has no password.
        if (!row?.passwordHash) {
            throw new UnauthorizedException('Wrong email or password')
        }

        const passwordComparison = await bcrypt.compare(password, row.passwordHash); 

        if (!passwordComparison) {
            throw new UnauthorizedException('Wrong email or password')
        }

        const { passwordHash: _passwordHash, ...user } = row;

        const tokens = await this.issueTokens(user.id);

        return {
            ...tokens,
            user: { ...user, role: user.hostedClubId ? 'organizer' : 'user'}
        }
    }

    async refresh({ refreshToken }: RefreshDto) {
        const tokenHash = hashToken(refreshToken);

        // Together: if the new token cannot be saved, the old one must stay valid, or the retry would look like a stolen token.
        const tokens = await this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<{ userId: string }[]>`
                UPDATE "RefreshToken"
                SET "revokedAt" = (NOW() AT TIME ZONE 'UTC')
                WHERE "tokenHash" = ${tokenHash}
                    AND "revokedAt" IS NULL
                    AND "expiresAt" > (NOW() AT TIME ZONE 'UTC')
                RETURNING "userId"
            `

            const row = rows[0];

            return row ? this.issueTokens(row.userId, tx) : null;
        });

        if (!tokens) {
            await this.prisma.$executeRaw`
                UPDATE "RefreshToken"
                SET "revokedAt" = (NOW() AT TIME ZONE 'UTC')
                WHERE "revokedAt" IS NULL
                    AND "userId" = (
                        SELECT "userId" FROM "RefreshToken"
                        WHERE "tokenHash" = ${tokenHash} AND "revokedAt" IS NOT NULL
                    )
            `

            throw new UnauthorizedException('Log in again')
        }

        return tokens;
    }

    async logout({ refreshToken }: RefreshDto): Promise<void> {
        await this.prisma.$executeRaw`
            UPDATE "RefreshToken"
            SET "revokedAt" = (NOW() AT TIME ZONE 'UTC')
            WHERE "tokenHash" = ${hashToken(refreshToken)} AND "revokedAt" IS NULL
        `
    }

    async resendVerification(userId: string): Promise<void> {
        const rows = await this.prisma.$queryRaw<{ email: string | null }[]>`
            SELECT email FROM "User" WHERE id = ${userId}
        `

        const user = rows[0];

        if (!user) throw new UnauthorizedException('Log in first');

        const { email } = user;

        if (!email) throw new BadRequestException('This account has no email');

        await this.prisma.$transaction((tx) => this.sendVerificationEmail(userId, email, tx));
    }

    async verifyEmail({ token }: TokenDto): Promise<void> {
        const rows = await this.prisma.$queryRaw<{ id: string }[]>`
            WITH used AS (
                UPDATE "EmailToken"
                SET "usedAt" = (NOW() AT TIME ZONE 'UTC')
                WHERE "tokenHash" = ${hashToken(token)}
                    AND type = 'verify_email'
                    AND "usedAt" IS NULL
                    AND "expiresAt" > (NOW() AT TIME ZONE 'UTC')
                RETURNING "userId"
            )
            UPDATE "User"
            SET "emailVerifiedAt" = (NOW() AT TIME ZONE 'UTC')
            WHERE id IN (SELECT "userId" FROM used)
            RETURNING id
        `

        if (!rows[0]) throw new BadRequestException('This link is invalid or has expired');
    }

    async forgotPassword({ email }: ForgotPasswordDto): Promise<void> {
        const rows = await this.prisma.$queryRaw<{ id: string }[]>`
            SELECT id FROM "User" WHERE email = ${email.toLowerCase()}
        `

        const user = rows[0];

        if (!user) return;

        await this.prisma.$transaction(async (tx) => {
            const token = await this.createEmailToken(user.id, 'reset_password', RESET_PASSWORD_TTL_MS, tx);

            await this.mail.send(email.toLowerCase(), 'Reset your Angama password', `Your password reset token: ${token}`, tx);
        });
    }

    async resetPassword({ token, password }: ResetPasswordDto): Promise<void> {
        const passwordHash = await bcrypt.hash(password, 10);

        const rows = await this.prisma.$queryRaw<{ id: string }[]>`
            WITH used AS (
                UPDATE "EmailToken"
                SET "usedAt" = (NOW() AT TIME ZONE 'UTC')
                WHERE "tokenHash" = ${hashToken(token)}
                    AND type = 'reset_password'
                    AND "usedAt" IS NULL
                    AND "expiresAt" > (NOW() AT TIME ZONE 'UTC')
                RETURNING "userId"
            ),
            changed AS (
                UPDATE "User"
                SET "passwordHash" = ${passwordHash}
                WHERE id IN (SELECT "userId" FROM used)
                RETURNING id
            ),
            revoked AS (
                UPDATE "RefreshToken"
                SET "revokedAt" = (NOW() AT TIME ZONE 'UTC')
                WHERE "revokedAt" IS NULL AND "userId" IN (SELECT id FROM changed)
            )
            SELECT id FROM changed
        `

        if (!rows[0]) throw new BadRequestException('This link is invalid or has expired');
    }

    private async sendVerificationEmail(userId: string, email: string, db: Db) {
        const token = await this.createEmailToken(userId, 'verify_email', VERIFY_EMAIL_TTL_MS, db);

        await this.mail.send(email, 'Confirm your Angama email', `Your email confirmation token: ${token}`, db);
    }

    private async createEmailToken(userId: string, type: 'verify_email' | 'reset_password', ttlMs: number, db: Db) {
        const token = randomBytes(32).toString('base64url');

        await db.$executeRaw`
            INSERT INTO "EmailToken" (id, "userId", type, "tokenHash", "expiresAt")
            VALUES (gen_random_uuid(), ${userId}, ${type}::"EmailTokenType", ${hashToken(token)}, ${new Date(Date.now() + ttlMs)})
        `

        return token
    }

    private async issueTokens(userId: string, db: Db = this.prisma) {
        const token = await this.jwt.signAsync({ sub: userId });
        const refreshToken = randomBytes(32).toString('base64url');

        await db.$executeRaw`
            INSERT INTO "RefreshToken" (id, "userId", "tokenHash", "expiresAt")
            VALUES (gen_random_uuid(), ${userId}, ${hashToken(refreshToken)}, ${new Date(Date.now() + REFRESH_TOKEN_TTL_MS)})
        `

        return { token, refreshToken };
    }
}
