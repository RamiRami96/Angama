import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import type { RegisterDto } from './dto/register.dto.js';
import { User } from '../generated/prisma/client.js';
import { LoginDto } from './dto/login.dto.js';
import type { RefreshDto } from './dto/refresh.dto.js';

type UserRow = User & {
    interests: string[];
    hostedClubId: string | null;
}

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
    constructor (
        private readonly prisma: PrismaService,
        private readonly jwt: JwtService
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

        if (!row) {
            throw new UnauthorizedException('Wrong email or password')
        }

        const passwordComparison = await bcrypt.compare(password, row.passwordHash); 

        if (!passwordComparison) {
            throw new UnauthorizedException('Wrong email or password')
        }

        const { passwordHash, ...user} = row;

        const tokens = await this.issueTokens(user.id);

        return {
            ...tokens,
            user: { ...user, role: user.hostedClubId ? 'organizer' : 'user'}
        }
    }

    async refresh({ refreshToken }: RefreshDto) {
        const tokenHash = hashToken(refreshToken);

        const rows = await this.prisma.$queryRaw<{ userId: string }[]>`
            UPDATE "RefreshToken"
            SET "revokedAt" = (NOW() AT TIME ZONE 'UTC')
            WHERE "tokenHash" = ${tokenHash}
                AND "revokedAt" IS NULL
                AND "expiresAt" > (NOW() AT TIME ZONE 'UTC')
            RETURNING "userId"
        `

        const row = rows[0];

        if (!row) {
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

        return this.issueTokens(row.userId)
    }

    async logout({ refreshToken }: RefreshDto): Promise<void> {
        await this.prisma.$executeRaw`
            UPDATE "RefreshToken"
            SET "revokedAt" = (NOW() AT TIME ZONE 'UTC')
            WHERE "tokenHash" = ${hashToken(refreshToken)} AND "revokedAt" IS NULL
        `
    }

    private async issueTokens(userId: string) {
        const token = await this.jwt.signAsync({ sub: userId });
        const refreshToken = randomBytes(32).toString('base64url');

        await this.prisma.$executeRaw`
            INSERT INTO "RefreshToken" (id, "userId", "tokenHash", "expiresAt")
            VALUES (gen_random_uuid(), ${userId}, ${hashToken(refreshToken)}, ${new Date(Date.now() + REFRESH_TOKEN_TTL_MS)})
        `

        return { token, refreshToken };
    }
}
