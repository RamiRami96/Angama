import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Application } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PushService } from '../../push/push.service.js';
import { ReviewRequestCommand } from './review-request.command.js';

@CommandHandler(ReviewRequestCommand)
export class ReviewRequestHandler implements ICommandHandler<ReviewRequestCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly push: PushService,
    ) {}

    async execute({ requestId, userId, status }: ReviewRequestCommand): Promise<Application> {
        const { row, title } = await this.prisma.$transaction(async (tx) => {
            const found = await tx.$queryRaw<{ status: string; clubId: string; hostId: string; title: string; seatsTotal: number }[]>`
                SELECT a.status, a."clubId", c."hostId", c.title, c."seatsTotal"
                FROM "Application" a
                JOIN "Club" c ON c.id = a."clubId"
                WHERE a.id = ${requestId}
                FOR UPDATE OF a, c
            `

            const request = found[0];

            if (!request) throw new NotFoundException('Request not found');
            if (request.hostId !== userId) throw new ForbiddenException('Only the host can review requests');
            if (request.status !== 'pending') throw new ConflictException('Request already reviewed');

            if (status === 'approved') {
                const [{ taken }] = await tx.$queryRaw<{ taken: number }[]>`
                    SELECT COUNT(*) AS taken FROM "Application"
                    WHERE "clubId" = ${request.clubId} AND status = 'approved'
                `

                if (taken >= request.seatsTotal) throw new ConflictException('This club is full');
            }

            const rows = await tx.$queryRaw<Application[]>`
                WITH updated AS (
                    UPDATE "Application"
                    SET status = ${status}, "reviewedAt" = (NOW() AT TIME ZONE 'UTC')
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

            return { row: rows[0], title: request.title };
        });

        await this.cache.invalidate(CLUBS_CACHE);

        await this.push.send(row.userId, status === 'approved' ? 'You are in' : 'Request declined', title);

        return row;
    }
}
