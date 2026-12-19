import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Club } from '../generated/prisma/client.js';
import type { CreateClubDto } from './dto/create-club.dto.js';
import type { ClubFiltersDto } from './dto/club-filters.dto.js';
import type { ClubRow } from './clubs.model.js';
import { CacheService, CLUBS_CACHE } from '../cache/cache.service.js';

@Injectable()
export class ClubsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    findAll(filters: ClubFiltersDto, userId: string) {
        return this.cache.remember(CLUBS_CACHE, `${userId}:${JSON.stringify(filters)}`, 30, () => this.queryList(filters, userId));
    }

    private async queryList(filters: ClubFiltersDto, userId: string) {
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
                CAST(COUNT(a.id) AS integer) AS "seatsTaken",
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
                AND DATE(c."startsAt") = COALESCE(${date}, DATE(c."startsAt"))
                AND (c.title || ' ' || c.place || ' ' || u.name) ILIKE ${search}
                AND (NOT ${online} OR c.place = 'Online')
                AND (NOT ${week} OR c."startsAt" BETWEEN NOW() and NOW() + INTERVAL '7 days')
            GROUP BY c.id, u.id
            HAVING NOT ${freeSeats} OR COUNT(a.id) < c."seatsTotal"
            ORDER BY c."startsAt"
        `

        return rows.map(({ organizerId, organizerName, ...club }) => ({
            ...club,
            organizer: { id: organizerId, name: organizerName },
        }))
    }

    async findOne(id: string, userId: string) {
        const rows = await this.prisma.$queryRaw<ClubRow[]>`
            SELECT c.id, c.type, c.title, c.description, c."startsAt", c."durationMin",
                c.place, c.language, c.level, c."seatsTotal",
                CAST(COUNT(a.id) AS integer) AS "seatsTaken",
                ARRAY(SELECT i.name FROM "_ClubToInterest" ci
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
            WHERE c.id = ${id}
            GROUP BY c.id, u.id
        `
        const club = rows[0]

        if(!club) throw new NotFoundException('Club not found')
        
        const { organizerId, organizerName, ...rest } = club

        return { ...rest, organizer: { id: organizerId, name: organizerName } }
    }

    async create(dto: CreateClubDto, userId: string) {
        const clubId = await this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<Club[]>`
                INSERT INTO "Club" 
                    (id, "hostId", type, title, description, "startsAt", "durationMin", place, language, "seatsTotal")
                VALUES
                    (gen_random_uuid(), ${userId}, ${dto.type}, ${dto.title}, ${dto.description}, ${new Date(dto.startsAt)}, ${dto.durationMin}, ${dto.place}, ${dto.language}, ${dto.seatsTotal})
                ON CONFLICT ("hostId") DO NOTHING
                RETURNING *
            `

            const row = rows[0];

            if (!row) throw new ConflictException('You already host a club')

            if (dto.interests.length) {
                await tx.$executeRaw`
                    INSERT INTO "_ClubToInterest" ("A", "B")
                    SELECT ${row.id}, id FROM "Interest"
                    WHERE name = ANY(${dto.interests})
                `
            }

            return row.id
        })

        await this.cache.invalidate(CLUBS_CACHE);

        return this.findOne(clubId, userId)
    }

    async remove(clubId: string, userId: string): Promise<Club> {
        const rows = await this.prisma.$queryRaw<Club[]>`
            DELETE FROM "Club"
            WHERE "hostId" = ${userId} AND id = ${clubId}
            RETURNING *
        `

        const club = rows[0];

        if (!club) throw new NotFoundException('Club not found')

        await this.cache.invalidate(CLUBS_CACHE);

        return club;
    } 
}
