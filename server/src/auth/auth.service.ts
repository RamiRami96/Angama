import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { RegisterDto } from './dto/register.dto.js';
import { User } from '../generated/prisma/client.js';
import { LoginDto } from './dto/login.dto.js';

type UserRow = User & {
    interests: string[];
    hostedClubId: string | null;
}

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

            if (!row) throw new ConflictException('this email is already registred')

            await tx.$executeRaw`
                INSERT INTO "_InterestToUser" ("A", "B")
                SELECT id, ${row.id} FROM "Interest"
                WHERE name = ANY(${interests})
            `

            return row
        })


        const token = await this.jwt.signAsync({ sub: user.id });

        return {
            token,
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

        const passwordComprassion = await bcrypt.compare(password, row.passwordHash); 

        if (!passwordComprassion) {
            throw new UnauthorizedException('Wrong email or password')
        }

        const { passwordHash, ...user} = row;

        const token = await this.jwt.signAsync({ sub: user.id})

        return {
            token,
            user: { ...user, role: user.hostedClubId ? 'organizer' : 'user'}
        }
    }
}
