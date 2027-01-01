import { NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Application } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TelegramMessages, type TelegramMessage } from '../../telegram/telegram.messages.js';
import { LeaveClubCommand } from './leave-club.command.js';

type LeftRow = Application & { hostId: string; title: string; memberName: string; hasStarted: boolean };

@CommandHandler(LeaveClubCommand)
export class LeaveClubHandler implements ICommandHandler<LeaveClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly messages: TelegramMessages,
    ) {}

    async execute({ clubId, userId }: LeaveClubCommand): Promise<Application> {
        const { row, telegram } = await this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<LeftRow[]>`
                DELETE FROM "Application" a
                USING "Club" c, "User" u
                WHERE a."clubId" = ${clubId} AND a."userId" = ${userId} AND a.status = 'approved'
                    AND c.id = a."clubId" AND u.id = a."userId"
                RETURNING a.*, c."hostId", c.title, u.name AS "memberName",
                    c."startsAt" <= (NOW() AT TIME ZONE 'UTC') AS "hasStarted"
            `;

            if (!rows[0]) throw new NotFoundException('You are not a member of this club');

            const { hostId, title, memberName, hasStarted, ...row } = rows[0];

            // After the start it is no news for the host.
            const telegram: TelegramMessage | undefined = hasStarted ? undefined : { userId: hostId, type: 'member_left', clubId, clubTitle: title, memberName };

            if (telegram) await this.messages.queue(telegram, tx);

            return { row, telegram };
        });

        await this.cache.invalidate(CLUBS_CACHE);

        if (telegram) this.messages.sendNow(telegram);

        return row;
    }
}
