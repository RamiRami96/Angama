import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadService } from '../prisma/read.service.js';
import { ApplicationRow, AvatarFile, MeRow, NotificationRow } from './me.model.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { DeleteClubCommand } from '../clubs/commands/delete-club.command.js';
import { ClubRow } from '../clubs/clubs.model.js';
import bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { retryOnConflict } from '../prisma/retry.js';
import { CacheService, CLUBS_CACHE } from '../cache/cache.service.js';
import { cutPage, decodeCursor } from '../common/cursor.js';
import { isValidCity, isValidName } from '../common/validation.js';
import { StorageService } from '../storage/storage.service.js';

const AVATAR_TYPES: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

@Injectable()
export class MeService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly storage: StorageService,
        private readonly reads: ReadService,
        private readonly commands: CommandBus,
    ) {}

    async findMe(userId: string): Promise<MeRow> {
        const rows = await this.prisma.$queryRaw<MeRow[]>`
            SELECT u.id, u.name, u.email, u.city, u."avatarUrl",
                u."emailVerifiedAt" IS NOT NULL AS "emailVerified",
                ARRAY(SELECT i.name FROM "_InterestToUser" iu
                    JOIN "Interest" i ON i.id = iu."A"
                    WHERE iu."B" = u.id ORDER BY i.name) AS interests,
                c.id AS "hostedClubId",
                CASE WHEN c.id IS NULL THEN 'user' ELSE 'organizer' END AS role
            FROM "User" u
            LEFT JOIN "Club" c ON c."hostId" = u.id
            WHERE u.id = ${userId}
        `

        const me = rows[0];

        if (!me) throw new UnauthorizedException('Log in first');

        return me
    }

    async update(userId: string, dto: UpdateMeDto): Promise<MeRow> {
        const email = dto.email.toLowerCase();

        await this.prisma.$transaction(async (tx) => {
            // A new email also cancels the tokens that were mailed to the old address.
            const updated = await tx.$executeRaw`
                WITH cancelled AS (
                    UPDATE "EmailToken" t
                    SET "usedAt" = (NOW() AT TIME ZONE 'UTC')
                    FROM "User" u
                    WHERE t."userId" = ${userId} AND t."usedAt" IS NULL
                        AND u.id = t."userId" AND u.email <> ${email}
                )
                UPDATE "User"
                SET name = ${dto.name}, email = ${email}, city = ${dto.city},
                    "emailVerifiedAt" = CASE WHEN email = ${email} THEN "emailVerifiedAt" ELSE NULL END
                WHERE id = ${userId}
            `

            if (!updated) throw new UnauthorizedException('Log in first');

            await tx.$executeRaw`
                DELETE FROM "_InterestToUser" WHERE "B" = ${userId}
            `

            await tx.$executeRaw`
                INSERT INTO "_InterestToUser" ("A", "B")
                SELECT id, ${userId} FROM "Interest"
                WHERE name = ANY(${dto.interests})
            `
        })

        await this.cache.invalidate(CLUBS_CACHE);

        return this.findMe(userId)
    }

    async updateName(userId: string, name: string): Promise<void> {
        if (!isValidName(name)) throw new BadRequestException('The name must have 2 to 50 characters');

        await this.prisma.$executeRaw`UPDATE "User" SET name = ${name} WHERE id = ${userId}`;
        await this.cache.invalidate(CLUBS_CACHE); // the list shows the name of the organizer
    }

    async updateCity(userId: string, city: string): Promise<void> {
        if (!isValidCity(city)) throw new BadRequestException('The city must have 2 to 50 characters');

        await this.prisma.$executeRaw`UPDATE "User" SET city = ${city} WHERE id = ${userId}`;
    }

    async updateInterests(userId: string, interestIds: number[]): Promise<void> {
        await this.prisma.$transaction(async (tx) => {
            const chosen = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "Interest" WHERE id = ANY(${interestIds})`;

            if (!chosen.length) throw new BadRequestException('Choose at least one interest');

            await tx.$executeRaw`DELETE FROM "_InterestToUser" WHERE "B" = ${userId} AND "A" <> ALL(${interestIds})`;
            await tx.$executeRaw`
                INSERT INTO "_InterestToUser" ("A", "B")
                SELECT id, ${userId} FROM "Interest" WHERE id = ANY(${interestIds})
                ON CONFLICT DO NOTHING
            `;
        });
    }

    async remove(userId: string, password: string): Promise<void> {
        const users = await this.prisma.$queryRaw<{ passwordHash: string | null }[]>`SELECT "passwordHash" FROM "User" WHERE id = ${userId}`;

        if (!users[0]) throw new UnauthorizedException('Log in first');

        if (!users[0].passwordHash) throw new ForbiddenException('This account has no password');

        const passwordMatches = await bcrypt.compare(password, users[0].passwordHash);

        if (!passwordMatches) throw new ForbiddenException('Wrong password');

        await this.delete(userId);
    }

    // Without a password: only for a user whose identity is already sure, like in a Telegram update.
    async delete(userId: string): Promise<void> {
        const clubs = await this.prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Club" WHERE "hostId" = ${userId}`;

        // Not left to ON DELETE CASCADE: this command also tells the members.
        for (const { id } of clubs) {
            await this.commands.execute(new DeleteClubCommand(id, userId)).catch((error: unknown) => {
                if (!(error instanceof NotFoundException)) throw error;
            });
        }

        const deleted = await retryOnConflict(() => this.prisma.$queryRaw<{ avatarUrl: string | null }[]>`
            DELETE FROM "User" WHERE id = ${userId} RETURNING "avatarUrl"
        `)

        if (!deleted[0]) throw new UnauthorizedException('Log in first');

        await this.cache.invalidate(CLUBS_CACHE);

        if (deleted[0].avatarUrl) await this.storage.remove(deleted[0].avatarUrl).catch(() => undefined);
    }

    async findNotifications(userId: string) {
        const [items, counted] = await this.reads.read(userId, (db) => Promise.all([
            db.$queryRaw<NotificationRow[]>`
                SELECT id, type, data, "readAt" IS NOT NULL AS read, "createdAt"
                FROM "Notification"
                WHERE "userId" = ${userId}
                ORDER BY "createdAt" DESC
                LIMIT 50
            `,
            db.$queryRaw<{ unread: number }[]>`
                SELECT COUNT(*)::int AS unread FROM "Notification"
                WHERE "userId" = ${userId} AND "readAt" IS NULL
            `,
        ]));

        return { items, unread: counted[0].unread };
    }

    async readNotifications(userId: string): Promise<void> {
        await this.prisma.$executeRaw`
            UPDATE "Notification" SET "readAt" = (NOW() AT TIME ZONE 'UTC')
            WHERE "userId" = ${userId} AND "readAt" IS NULL
        `
        await this.cache.markChanged(userId);
    }

    async findAllApplications(userId: string) {
        const rows = await this.prisma.$queryRaw<ApplicationRow[]>`
            SELECT a.id AS "applicationId", a.status, a.message,
                c.id, c.type, c.title, c.description, c."startsAt", c."durationMin",
                c.place, c.language, c.level, c."seatsTotal",
                (SELECT CAST(COUNT(*) AS integer) FROM "Application" x
                    WHERE x."clubId" = c.id AND x.status = 'approved') AS "seatsTaken",
                ARRAY(SELECT i.name FROM "_ClubToInterest" ci
                    JOIN "Interest" i ON i.id = ci."B"
                    WHERE ci."A" = c.id ORDER BY i.name) AS interests,
                u.id AS "organizerId",
                u.name AS "organizerName",
                a.status AS "myStatus"
            FROM "Application" a
            JOIN "Club" c ON c.id = a."clubId"
            JOIN "User" u ON u.id = c."hostId"
            WHERE a."userId" = ${userId}
            ORDER BY a."appliedAt" DESC
        `

        return rows.map(({ applicationId, status, message, organizerId, organizerName, ...club }) => ({
            id: applicationId,
            status,
            message,
            club: { ...club, organizer: { id: organizerId, name: organizerName } },
        }))
    }

    async findGoing(userId: string, cursor: string | undefined) {
        const pageSize = 5;
        const after = decodeCursor(cursor);

        const rows = await this.prisma.$queryRaw<ClubRow[]>`
            SELECT c.id, c.type, c.title, c.description, c."startsAt",
                c."durationMin", c.place, c.language, c.level, c."seatsTotal",
                (SELECT CAST(COUNT(*) AS integer) FROM "Application" x
                    WHERE x."clubId" = c.id AND x.status = 'approved') AS "seatsTaken",
                ARRAY (SELECT i.name FROM "_ClubToInterest" ci
                    JOIN "Interest" i ON i.id = ci."B"
                    WHERE ci."A" = c.id ORDER BY i.name) AS interests,
                u.id AS "organizerId",
                u.name AS "organizerName",
                a.status AS "myStatus"
            FROM "Application" a
            JOIN "Club" c ON c.id = a."clubId"
            JOIN "User" u ON u.id = c."hostId"
            WHERE a."userId" = ${userId} AND a.status = 'approved'
                AND (${after.at}::timestamp IS NULL
                    OR (c."startsAt", c.id) > (${after.at}::timestamp, ${after.id}))
            ORDER BY c."startsAt", c.id
            LIMIT ${pageSize + 1}
        `

        const counts = await this.prisma.$queryRaw<{ total: bigint }[]>`
            SELECT COUNT(*) AS total FROM "Application"
            WHERE "userId" = ${userId} AND status = 'approved'
        `

        const total = Number(counts[0].total);

        const { page, nextCursor } = cutPage(rows, pageSize, (row) => row.startsAt);

        const items = page.map(({ organizerId, organizerName, ...club }) => ({
            ...club,
            organizer: { id: organizerId, name: organizerName },
        }))

        return { items, nextCursor, total }
    }

    async uploadAvatar(userId: string, file: AvatarFile | undefined): Promise<MeRow> {
        if (!file) throw new BadRequestException('Photo is required')
        
        const extension = AVATAR_TYPES[file.mimetype];

        if (!extension) throw new BadRequestException('Only JPEG, PNG or WebP photos are allowed');

        const url = await this.storage.upload(`avatars/${randomUUID()}.${extension}`, file.buffer, file.mimetype);

        const updated = await this.prisma.$queryRaw<{ previous: string | null }[]>`
            UPDATE "User" u SET "avatarUrl" = ${url}
            FROM (SELECT "avatarUrl" FROM "User" WHERE id = ${userId}) old
            WHERE u.id = ${userId}
            RETURNING old."avatarUrl" AS previous
        `

        if (!updated[0]) throw new UnauthorizedException('Log in first');

        if (updated[0].previous) await this.storage.remove(updated[0].previous).catch(() => undefined);

        return this.findMe(userId)
    } 
}
