import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApplyDto } from './dto/apply.dto.js';
import { Application } from '../generated/prisma/client.js';
import { RequestRow } from './applications.model.js';
import { ReviewDto } from './dto/review.dto.js';
import { CacheService, CLUBS_CACHE } from '../cache/cache.service.js';

@Injectable()
export class ApplicationsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    async apply(clubId: string, userId: string, dto: ApplyDto) {
        const clubs = await this.prisma.$queryRaw<{ hostId: string, isFull: boolean }[]>`
            SELECT c."hostId",
                   c."seatsTotal" <= (
                    SELECT COUNT(*) FROM "Application" a
                    WHERE a."clubId" = c.id AND a.status = 'approved'
                    ) AS "isFull"
            FROM "Club" c
            WHERE c.id = ${clubId}
        `

        const club = clubs[0]

        if (!club) throw new NotFoundException('Club not found');
        if (club.hostId === userId) throw new BadRequestException('You host this club');
        if (club.isFull) throw new ConflictException('This club is full');

        const rows = await this.prisma.$queryRaw<Application[]>`
            INSERT INTO "Application" (id, "userId", "clubId", message)
            VALUES (gen_random_uuid(), ${userId}, ${clubId}, ${dto.message})
            ON CONFLICT ("userId", "clubId") DO NOTHING
            RETURNING *
        `

        const row = rows[0];

        if (!row) throw new ConflictException('You already applied')

        await this.cache.invalidate(CLUBS_CACHE);

        return row
    }

    async findRequests(clubId: string, userId: string, page: string | undefined) {
        const pageSize = 5;
        const pageNum = Math.max(Number(page) || 1, 1);
        const offset = (pageNum - 1) * pageSize;

        const clubs = await this.prisma.$queryRaw<{ hostId: string }[]>`
            SELECT "hostId" FROM "Club" WHERE id = ${clubId}
        `

        const club = clubs[0];

        if (!club) throw new NotFoundException('Club not found');
        
        if (club.hostId !== userId) throw new ForbiddenException('Only the host can see requests');


        const rows = await this.prisma.$queryRaw<RequestRow[]>`
            SELECT a.id, a."clubId", a.message, u.id AS "userId", u.name AS "userName",
                ARRAY(
                    SELECT i.name FROM "Interest" i
                    JOIN "_InterestToUser" iu ON iu."A" = i.id
                    WHERE iu."B" = u.id
                ) AS interests
            FROM "Application" a
            JOIN "User" u ON u.id = a."userId"
            WHERE a."clubId" = ${clubId} AND a.status = 'pending'
            ORDER BY a."createdAt"
            LIMIT ${pageSize} OFFSET ${offset}
        `

        const counts = await this.prisma.$queryRaw<{ total: bigint }[]>`
            SELECT COUNT(*) AS total FROM "Application"
            WHERE "clubId" = ${clubId} AND status = 'pending'
        `

        const count = counts[0]

        const total = Number(count.total)

        const items = rows.map(({ userId: requesterId, userName, interests, ...request }) => ({
            ...request,
            user: { id: requesterId, name: userName, interests },
        }))

        return { items, nextPage: offset + pageSize < total ? pageNum + 1 : null, total }
    }

    async review(requestId: string, userId: string, dto: ReviewDto): Promise<Application> {
        const found = await this.prisma.$queryRaw<{ status: string; hostId: string; isFull: boolean }[]>`
            SELECT a.status, c."hostId",
                   c."seatsTotal" <= (
                       SELECT COUNT(*) FROM "Application" x
                       WHERE x."clubId" = c.id AND x.status = 'approved'
                    ) AS "isFull"
            FROM "Application" a
            JOIN "Club" c ON c.id = a."clubId"
            WHERE a.id = ${requestId}
        `

        const request = found[0];

        if (!request) throw new NotFoundException('Request not found');
        if (request.hostId !== userId) throw new ForbiddenException('Only the host can review requests');
        if (request.status !== 'pending') throw new ConflictException('Request already reviewed');
        if (dto.status === 'approved' && request.isFull) throw new ConflictException('This club is full');

        const rows = await this.prisma.$queryRaw<Application[]>`
            UPDATE "Application"
            SET status = ${dto.status}, "reviewedAt" = NOW()
            WHERE id = ${requestId}
            RETURNING *
        `

        const row = rows[0];

        await this.cache.invalidate(CLUBS_CACHE);

        return row;
    }

    async withdraw(applicationId: string, userId: string): Promise<Application> {
        const rows = await this.prisma.$queryRaw<Application[]>`
            DELETE FROM "Application"
            WHERE id = ${applicationId} AND "userId" = ${userId} AND status = 'pending'
            RETURNING *
        `

        const row = rows[0];

        if (!row) throw new NotFoundException('Application not found');

        await this.cache.invalidate(CLUBS_CACHE);

        return row;
    }

    async leave(clubId: string, userId: string): Promise<Application> {
        const rows = await this.prisma.$queryRaw<Application[]>`
            DELETE FROM "Application"
            WHERE "clubId" = ${clubId} AND "userId" = ${userId} AND status = 'approved'
            RETURNING *
        `

        const row = rows[0];

        if (!row) throw new NotFoundException('You are not a member of this club');

        await this.cache.invalidate(CLUBS_CACHE);

        return row;
    }
}
