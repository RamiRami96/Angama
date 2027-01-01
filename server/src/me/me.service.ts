import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReadService } from '../prisma/read.service.js';
import { ApplicationRow, MeRow, NotificationRow } from './me.model.js';
import { DeleteClubCommand } from '../clubs/commands/delete-club.command.js';
import { retryOnConflict } from '../prisma/retry.js';
import { CacheService, CLUBS_CACHE } from '../cache/cache.service.js';
import { isValidCity, isValidName } from '../common/validation.js';

@Injectable()
export class MeService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly reads: ReadService,
        private readonly commands: CommandBus,
    ) {}

    async findMe(userId: string): Promise<MeRow> {
        const rows = await this.prisma.$queryRaw<MeRow[]>`
            SELECT u.id, u.name, u.city,
                ARRAY(SELECT i.name FROM "_InterestToUser" iu
                    JOIN "Interest" i ON i.id = iu."A"
                    WHERE iu."B" = u.id ORDER BY i.name) AS interests,
                c.id AS "hostedClubId"
            FROM "User" u
            LEFT JOIN "Club" c ON c."hostId" = u.id
            WHERE u.id = ${userId}
        `

        const me = rows[0];

        if (!me) throw new UnauthorizedException('Log in first');

        return me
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

    async delete(userId: string): Promise<void> {
        const clubs = await this.prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Club" WHERE "hostId" = ${userId}`;

        // Not left to ON DELETE CASCADE: this command also tells the members.
        for (const { id } of clubs) {
            await this.commands.execute(new DeleteClubCommand(id, userId)).catch((error: unknown) => {
                if (!(error instanceof NotFoundException)) throw error;
            });
        }

        const deleted = await retryOnConflict(() => this.prisma.$queryRaw<{ id: string }[]>`
            DELETE FROM "User" WHERE id = ${userId} RETURNING id
        `)

        if (!deleted[0]) throw new UnauthorizedException('Log in first');

        await this.cache.invalidate(CLUBS_CACHE);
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
}
