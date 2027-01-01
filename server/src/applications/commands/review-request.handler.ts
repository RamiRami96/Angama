import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { retryOnConflict } from '../../prisma/retry.js';
import { TelegramMessages, type TelegramMessage } from '../../telegram/telegram.messages.js';
import { AlreadyReviewedException, ClubFullException, ClubOverException } from '../applications.errors.js';
import { ReviewRequestCommand } from './review-request.command.js';

@CommandHandler(ReviewRequestCommand)
export class ReviewRequestHandler implements ICommandHandler<ReviewRequestCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly messages: TelegramMessages,
    ) {}

    async execute({ requestId, userId, status }: ReviewRequestCommand): Promise<void> {
        const telegram = await retryOnConflict(() => this.prisma.$transaction(async (tx) => {
            const found = await tx.$queryRaw<{ guestId: string; status: string; clubId: string; hostId: string; title: string; seatsTotal: number; isOver: boolean }[]>`
                SELECT a."userId" AS "guestId", a.status, a."clubId", c."hostId", c.title, c."seatsTotal",
                    c."startsAt" + c."durationMin" * INTERVAL '1 minute' <= (NOW() AT TIME ZONE 'UTC') AS "isOver"
                FROM "Application" a
                JOIN "Club" c ON c.id = a."clubId"
                WHERE a.id = ${requestId}
                FOR UPDATE OF c, a
            `

            const request = found[0];

            if (!request) throw new NotFoundException('Request not found');
            if (request.hostId !== userId) throw new ForbiddenException('Only the host can review requests');
            if (request.status !== 'pending') throw new AlreadyReviewedException();

            if (status === 'approved') {
                // Not "has started": a guest who is late may still come.
                if (request.isOver) throw new ClubOverException();

                const [{ taken }] = await tx.$queryRaw<{ taken: number }[]>`
                    SELECT COUNT(*) AS taken FROM "Application"
                    WHERE "clubId" = ${request.clubId} AND status = 'approved'
                `

                if (taken >= request.seatsTotal) throw new ClubFullException();
            }

            await tx.$executeRaw`
                UPDATE "Application"
                SET status = ${status}, "reviewedAt" = (NOW() AT TIME ZONE 'UTC')
                WHERE id = ${requestId}
            `

            const telegram: TelegramMessage = { userId: request.guestId, type: `request_${status}`, clubTitle: request.title };

            await this.messages.queue(telegram, tx);

            return telegram;
        }));

        if (status === 'approved') await this.cache.invalidate(CLUBS_CACHE);

        this.messages.sendNow(telegram);
    }
}
