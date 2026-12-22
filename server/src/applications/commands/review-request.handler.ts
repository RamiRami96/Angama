import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Application } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ReviewRequestCommand } from './review-request.command.js';

@CommandHandler(ReviewRequestCommand)
export class ReviewRequestHandler implements ICommandHandler<ReviewRequestCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    async execute({ requestId, userId, status }: ReviewRequestCommand): Promise<Application> {
        const found = await this.prisma.$queryRaw<{ status: string; userId: string; hostId: string; title: string; isFull: boolean }[]>`
            SELECT a.status, a."userId", c."hostId", c.title,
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
        if (status === 'approved' && request.isFull) throw new ConflictException('This club is full');

        const rows = await this.prisma.$queryRaw<Application[]>`
            WITH updated AS (
                UPDATE "Application"
                SET status = ${status}, "reviewedAt" = NOW()
                WHERE id = ${requestId}
                RETURNING *
            ),
            notified AS (
                INSERT INTO "Notification" (id, "userId", type, data)
                SELECT gen_random_uuid(), "userId", ${`request_${status}`}::text,
                       jsonb_build_object('requestId', id, 'clubId', "clubId", 'clubTitle', ${request.title}::text)
                FROM updated
            )
            SELECT * FROM updated
        `

        const row = rows[0];

        await this.cache.invalidate(CLUBS_CACHE);

        return row;
    }
}
