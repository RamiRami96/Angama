import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { maxLength } from 'class-validator';
import type { Application } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { retryOnConflict } from '../../prisma/retry.js';
import { PushService } from '../../push/push.service.js';
import { TelegramMessages, type TelegramMessage } from '../../telegram/telegram.messages.js';
import { AlreadyAppliedException, ClubFullException, ClubStartedException, OwnClubException } from '../applications.errors.js';
import { RequestsStream } from '../requests.stream.js';
import { ApplyToClubCommand, MESSAGE_MAX } from './apply-to-club.command.js';

@CommandHandler(ApplyToClubCommand)
export class ApplyToClubHandler implements ICommandHandler<ApplyToClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly stream: RequestsStream,
        private readonly push: PushService,
        private readonly messages: TelegramMessages,
    ) {}

    async execute({ clubId, userId, message }: ApplyToClubCommand): Promise<Application> {
        // Here too, not only in ApplyDto: the bot does not go through HTTP.
        if (!maxLength(message, MESSAGE_MAX)) throw new BadRequestException(`The message can have up to ${MESSAGE_MAX} characters`);

        const { row, push, telegram } = await retryOnConflict(() => this.prisma.$transaction(async (tx) => {
            const clubs = await tx.$queryRaw<{ hostId: string, title: string, hasStarted: boolean, isFull: boolean }[]>`
                SELECT c."hostId", c.title,
                       c."startsAt" <= (NOW() AT TIME ZONE 'UTC') AS "hasStarted",
                       c."seatsTotal" <= (
                        SELECT COUNT(*) FROM "Application" a
                        WHERE a."clubId" = c.id AND a.status = 'approved'
                        ) AS "isFull"
                FROM "Club" c
                WHERE c.id = ${clubId}
                FOR KEY SHARE OF c
            `

            const club = clubs[0]

            if (!club) throw new NotFoundException('Club not found');
            if (club.hostId === userId) throw new OwnClubException();
            if (club.hasStarted) throw new ClubStartedException();
            if (club.isFull) throw new ClubFullException();

            const rows = await tx.$queryRaw<Application[]>`
                WITH created AS (
                    INSERT INTO "Application" (id, "userId", "clubId", message)
                    VALUES (gen_random_uuid(), ${userId}, ${clubId}, ${message})
                    ON CONFLICT ("userId", "clubId") DO NOTHING
                    RETURNING *
                ),
                notified AS (
                    INSERT INTO "Notification" (id, "userId", type, data)
                    SELECT gen_random_uuid(), ${club.hostId}::text, 'request_received',
                           jsonb_build_object('requestId', id, 'clubId', "clubId", 'clubTitle', ${club.title}::text)
                    FROM created
                )
                SELECT * FROM created
            `

            const row = rows[0];

            if (!row) throw new AlreadyAppliedException()

            const push = { userId: club.hostId, title: 'New request', body: club.title };

            const telegram: TelegramMessage = { userId: club.hostId, type: 'request_received', clubTitle: club.title, requestId: row.id };

            await this.push.queue(push, tx);
            await this.messages.queue(telegram, tx);

            return { row, push, telegram };
        }));

        this.stream.emit(push.userId, row);

        this.push.sendNow(push);
        this.messages.sendNow(telegram);

        return row
    }
}
