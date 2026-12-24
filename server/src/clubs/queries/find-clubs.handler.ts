import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ClubListItem, ClubRow } from '../clubs.model.js';
import type { ClubFiltersDto } from '../dto/club-filters.dto.js';
import { FindClubsQuery } from './find-clubs.query.js';

@QueryHandler(FindClubsQuery)
export class FindClubsHandler implements IQueryHandler<FindClubsQuery> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    execute({ filters, userId }: FindClubsQuery) {
        return this.cache.remember(CLUBS_CACHE, `${userId}:${JSON.stringify(filters)}`, 30, () => this.queryList(filters, userId));
    }

    private async queryList(filters: ClubFiltersDto, userId: string): Promise<ClubListItem[]> {
        const type = filters.type ?? null;
        const language = filters.language ?? null;
        const date = filters.date ?? null;
        const freeSeats = filters.freeSeats === 'true';
        const online = filters.online === 'true';
        const week = filters.week === 'true';

        const search = `%${(filters.search?.trim() ?? '').replace(/[\\%_]/g, '\\$&')}%`;

        const rows = await this.prisma.$queryRaw<ClubRow[]>`
            SELECT c.id, c.type, c.title, c.description, c."startsAt", c."durationMin",
                c.place, c.language, c.level, c."seatsTotal",
                CAST(COUNT(a."clubId") AS integer) AS "seatsTaken",
                ARRAY(Select i.name FROM "_ClubToInterest" ci
                    JOIN "Interest" i ON i.id = ci."B"
                    WHERE ci."A" = c.id ORDER BY i.name) AS interests,
            u.id AS "organizerId",
            u.name AS "organizerName",
            CASE WHEN c."hostId" = ${userId} then 'host' 
                ELSE COALESCE(
                    (SELECT CAST(m.status AS text) FROM "Application" m
                    WHERE m."clubId" = c.id AND m."userId" = ${userId}),
                    'none')
            END AS "myStatus"
            FROM "Club" c
            JOIN "User" u ON u.id = c."hostId"
            LEFT JOIN "Application" a ON a."clubId" = c.id AND a.status = 'approved'
            WHERE c.type = COALESCE(${type}, c.type)
                AND c.language = COALESCE(${language}, c.language)
                AND (${date}::date IS NULL
                    OR (c."startsAt" >= ${date}::date AND c."startsAt" < ${date}::date + 1))
                AND (c.title || ' ' || c.place || ' ' || u.name) ILIKE ${search}
                AND (NOT ${online} OR c.place = 'Online')
                AND (NOT ${week} OR c."startsAt" BETWEEN NOW() and NOW() + INTERVAL '7 days')
            GROUP BY c.id, u.id
            HAVING NOT ${freeSeats} OR COUNT(a."clubId") < c."seatsTotal"
            ORDER BY c."startsAt"
        `

        return rows.map(({ organizerId, organizerName, ...club }) => ({
            ...club,
            organizer: { id: organizerId, name: organizerName },
        }))
    }
}
