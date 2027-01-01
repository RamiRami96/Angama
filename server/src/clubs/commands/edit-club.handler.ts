import { NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { ClubStartedException } from '../../applications/applications.errors.js';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Club } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { retryOnConflict } from '../../prisma/retry.js';
import { TelegramMessages, type TelegramMessage } from '../../telegram/telegram.messages.js';
import { ClubInPastException, NoInterestsException, TooFewSeatsException } from '../clubs.errors.js';
import { EditClubCommand } from './edit-club.command.js';

// What can change the mind of somebody who is coming.
const IMPORTANT = ['type', 'startsAt', 'durationMin', 'place', 'language'] as const;

type Row = Pick<Club, 'title' | 'description' | 'seatsTotal' | (typeof IMPORTANT)[number]> & { seatsTaken: number; hasStarted: boolean };

@CommandHandler(EditClubCommand)
export class EditClubHandler implements ICommandHandler<EditClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly messages: TelegramMessages,
    ) {}

    async execute({ clubId, userId, changes }: EditClubCommand): Promise<void> {
        const messages = await retryOnConflict(() => this.prisma.$transaction(async (tx) => {
            // Locked, so nobody can be approved between counting the members and saving the seats.
            const [old] = await tx.$queryRaw<Row[]>`
                SELECT title, description, type, "startsAt", "durationMin", place, language, "seatsTotal",
                    "startsAt" <= (NOW() AT TIME ZONE 'UTC') AS "hasStarted",
                    (SELECT CAST(COUNT(*) AS integer) FROM "Application" a
                        WHERE a."clubId" = "Club".id AND a.status = 'approved') AS "seatsTaken"
                FROM "Club"
                WHERE id = ${clubId} AND "hostId" = ${userId}
                FOR UPDATE
            `;

            if (!old) throw new NotFoundException('Club not found');
            if (old.hasStarted) throw new ClubStartedException();

            const club = { ...old, ...changes, startsAt: changes.startsAt ? new Date(changes.startsAt) : old.startsAt };

            if (club.startsAt <= new Date()) throw new ClubInPastException();
            if (club.seatsTotal < old.seatsTaken) throw new TooFewSeatsException(old.seatsTaken);

            await tx.$executeRaw`
                UPDATE "Club"
                SET title = ${club.title}, description = ${club.description}, type = ${club.type}, "startsAt" = ${club.startsAt},
                    "durationMin" = ${club.durationMin}, place = ${club.place}, language = ${club.language}, "seatsTotal" = ${club.seatsTotal}
                WHERE id = ${clubId}
            `;

            if (changes.interestIds) {
                await tx.$executeRaw`DELETE FROM "_ClubToInterest" WHERE "A" = ${clubId}`;
                const linked = await tx.$executeRaw`
                    INSERT INTO "_ClubToInterest" ("A", "B")
                    SELECT ${clubId}, id FROM "Interest" WHERE id = ANY(${changes.interestIds})
                `;

                if (!linked) throw new NoInterestsException();
            }

            // Compared with the old values, so the same change that runs again tells nobody.
            if (IMPORTANT.every((field) => club[field].valueOf() === old[field].valueOf())) return [];

            const people = await tx.$queryRaw<{ userId: string }[]>`
                SELECT "userId" FROM "Application" WHERE "clubId" = ${clubId} AND status <> 'declined'
            `;
            const messages = people.map((person): TelegramMessage => ({ userId: person.userId, type: 'club_changed', clubId }));

            for (const message of messages) await this.messages.queue(message, tx);

            return messages;
        }));

        await this.cache.invalidate(CLUBS_CACHE);

        for (const message of messages) this.messages.sendNow(message);
    }
}
