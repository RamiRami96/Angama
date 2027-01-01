import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Application } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { retryOnConflict } from '../../prisma/retry.js';
import { TelegramMessages, type TelegramMessage } from '../../telegram/telegram.messages.js';
import { ClubStartedException, NotMemberException } from '../applications.errors.js';
import { RemoveMemberCommand } from './remove-member.command.js';

@CommandHandler(RemoveMemberCommand)
export class RemoveMemberHandler implements ICommandHandler<RemoveMemberCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly messages: TelegramMessages,
    ) {}

    async execute({ requestId, userId }: RemoveMemberCommand): Promise<Application> {
        const { row, telegram } = await retryOnConflict(() => this.prisma.$transaction(async (tx) => {
            const found = await tx.$queryRaw<{ status: string; hostId: string; title: string; hasStarted: boolean }[]>`
                SELECT a.status, c."hostId", c.title, c."startsAt" <= (NOW() AT TIME ZONE 'UTC') AS "hasStarted"
                FROM "Application" a
                JOIN "Club" c ON c.id = a."clubId"
                WHERE a.id = ${requestId}
                FOR UPDATE OF c, a
            `;

            const member = found[0];

            if (!member) throw new NotFoundException('Request not found');
            if (member.hostId !== userId) throw new ForbiddenException('Only the host can remove members');
            if (member.status !== 'approved') throw new NotMemberException();
            if (member.hasStarted) throw new ClubStartedException();

            // Declined, not deleted: otherwise the guest could apply again at once.
            const [row] = await tx.$queryRaw<Application[]>`
                UPDATE "Application"
                SET status = 'declined', "reviewedAt" = (NOW() AT TIME ZONE 'UTC')
                WHERE id = ${requestId}
                RETURNING *
            `;
            const telegram: TelegramMessage = { userId: row.userId, type: 'member_removed', clubTitle: member.title };

            await this.messages.queue(telegram, tx);

            return { row, telegram };
        }));

        await this.cache.invalidate(CLUBS_CACHE);

        this.messages.sendNow(telegram);

        return row;
    }
}
