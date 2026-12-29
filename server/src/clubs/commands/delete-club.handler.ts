import { NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Club } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { retryOnConflict } from '../../prisma/retry.js';
import { TelegramMessages, type TelegramMessage } from '../../telegram/telegram.messages.js';
import { DeleteClubCommand } from './delete-club.command.js';

@CommandHandler(DeleteClubCommand)
export class DeleteClubHandler implements ICommandHandler<DeleteClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly messages: TelegramMessages,
    ) {}

    async execute({ clubId, userId }: DeleteClubCommand): Promise<Club> {
        const { club, messages } = await retryOnConflict(() => this.prisma.$transaction(async (tx) => {
            // Locked first, so nobody can apply between reading the requests and deleting them.
            const found = await tx.$queryRaw<{ hasStarted: boolean }[]>`
                SELECT "startsAt" <= (NOW() AT TIME ZONE 'UTC') AS "hasStarted" FROM "Club"
                WHERE "hostId" = ${userId} AND id = ${clubId}
                FOR UPDATE
            `

            if (!found[0]) throw new NotFoundException('Club not found')

            // Hosts also delete old clubs, to make a new one. That is no news for the members.
            const people = found[0].hasStarted ? [] : await tx.$queryRaw<{ userId: string }[]>`
                SELECT "userId" FROM "Application" WHERE "clubId" = ${clubId} AND status <> 'declined'
            `

            const [club] = await tx.$queryRaw<Club[]>`
                DELETE FROM "Club"
                WHERE id = ${clubId}
                RETURNING id, "hostId", type, title, description, "startsAt", "durationMin",
                    place, language, level, "seatsTotal", "createdAt"
            `

            const messages = people.map((person): TelegramMessage => ({ userId: person.userId, type: 'club_deleted', clubTitle: club.title }));

            for (const message of messages) await this.messages.queue(message, tx);

            return { club, messages };
        }));

        await this.cache.invalidate(CLUBS_CACHE);

        for (const message of messages) this.messages.sendNow(message);

        return club;
    }
}
