import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import { cutPage, decodeCursor } from '../../common/cursor.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ReadService } from '../../prisma/read.service.js';
import type { ClubRow, ClubsPage, SharedClubsPage } from '../clubs.model.js';
import type { ClubFiltersDto } from '../dto/club-filters.dto.js';
import { FindClubsQuery } from './find-clubs.query.js';

@QueryHandler(FindClubsQuery)
export class FindClubsHandler implements IQueryHandler<FindClubsQuery> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly reads: ReadService,
    ) {}

    // The clubs are the same for everyone, so all users share them in Redis. Only myStatus is asked for each user.
    async execute({ filters, userId }: FindClubsQuery): Promise<ClubsPage> {
        const { items, nextCursor } = await this.cache.remember(CLUBS_CACHE, JSON.stringify(filters), 30,
            () => this.reads.read(CLUBS_CACHE, (db) => this.queryList(db, filters)));

        if (!items.length) return { items: [], nextCursor };

        const rows = await this.prisma.$queryRaw<{ clubId: string; status: string }[]>`
            SELECT "clubId", CAST(status AS text) AS status FROM "Application"
            WHERE "userId" = ${userId} AND "clubId" = ANY(${items.map((club) => club.id)})
        `
        const statuses = new Map(rows.map(({ clubId, status }) => [clubId, status]));

        return {
            items: items.map((club) => ({
                ...club,
                myStatus: club.organizer.id === userId ? 'host' : statuses.get(club.id) ?? 'none',
            })),
            nextCursor,
        };
    }

    private async queryList(db: PrismaService, filters: ClubFiltersDto): Promise<SharedClubsPage> {
        const pageSize = 20;
        const after = decodeCursor(filters.cursor);
        const type = filters.type ?? null;
        const language = filters.language ?? null;
        const date = filters.date ?? null;
        const freeSeats = filters.freeSeats === 'true';
        const online = filters.online === 'true';
        const week = filters.week === 'true';

        const text = filters.search?.trim() || null;
        const search = text ? `%${text.replace(/[\\%_]/g, '\\$&')}%` : null;

        const rows = await db.$queryRaw<Omit<ClubRow, 'myStatus'>[]>`
            SELECT c.id, c.type, c.title, c.description, c."startsAt", c."durationMin",
                c.place, c.language, c.level, c."seatsTotal",
                s."seatsTaken",
                ARRAY(Select i.name FROM "_ClubToInterest" ci
                    JOIN "Interest" i ON i.id = ci."B"
                    WHERE ci."A" = c.id ORDER BY i.name) AS interests,
            u.id AS "organizerId",
            u.name AS "organizerName"
            FROM "Club" c
            JOIN "User" u ON u.id = c."hostId"
            CROSS JOIN LATERAL (
                SELECT CAST(COUNT(*) AS integer) AS "seatsTaken" FROM "Application" a
                WHERE a."clubId" = c.id AND a.status = 'approved'
            ) s
            WHERE c."startsAt" > (NOW() AT TIME ZONE 'UTC')
                AND (${type}::"ClubType" IS NULL OR c.type = ${type}::"ClubType")
                AND (${language}::text IS NULL OR c.language = ${language})
                AND (${date}::date IS NULL
                    OR (c."startsAt" >= ${date}::date AND c."startsAt" < ${date}::date + 1))
                AND (${search}::text IS NULL
                    OR c."searchText" ILIKE ${search}
                    OR c."searchVector" @@ websearch_to_tsquery('english', ${text}))
                AND (NOT ${online} OR c.place = 'Online')
                AND (NOT ${week} OR c."startsAt" <= (NOW() AT TIME ZONE 'UTC') + INTERVAL '7 days')
                AND (NOT ${freeSeats} OR s."seatsTaken" < c."seatsTotal")
                AND (${after.at}::timestamp IS NULL
                    OR (c."startsAt", c.id) > (${after.at}::timestamp, ${after.id}))
            ORDER BY c."startsAt", c.id
            LIMIT ${pageSize + 1}
        `

        const { page, nextCursor } = cutPage(rows, pageSize, (row) => row.startsAt);

        const items = page.map(({ organizerId, organizerName, ...club }) => ({
            ...club,
            organizer: { id: organizerId, name: organizerName },
        }))

        return { items, nextCursor }
    }
}
