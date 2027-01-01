import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import * as Sentry from '@sentry/node';
import { PrismaService } from '../prisma/prisma.service.js';
import { isBotOn, TELEGRAM_QUEUE } from './telegram.messages.js';

// Runs in the worker. Queues one message for the host and each member, 2 hours before their club starts.
@Injectable()
export class Reminders {
    private readonly logger = new Logger(Reminders.name);

    constructor(private readonly prisma: PrismaService) {}

    @Interval(60_000)
    async run() {
        if (!isBotOn() || !process.env.RABBITMQ_URL) return;

        // The id is the same in every worker and every minute, so a reminder is queued once. Rows stay in the outbox
        // for 7 days, much longer than the 2 hours. Sorted, so two workers cannot wait for each other.
        // People who joined, and hosts who published, in the last 2 hours do not need a reminder.
        await this.prisma.$executeRaw`
            INSERT INTO "Outbox" (id, queue, payload)
            SELECT concat_ws(':', 'reminder', c.id, u.id, c."startsAt"), ${TELEGRAM_QUEUE},
                jsonb_build_object('type', 'reminder', 'userId', u.id, 'clubId', c.id, 'startsAt', c."startsAt")
            FROM "Club" c
            JOIN LATERAL (
                SELECT c."hostId" AS "userId", c."createdAt" AS since
                UNION ALL
                SELECT a."userId", a."reviewedAt" FROM "Application" a
                WHERE a."clubId" = c.id AND a.status = 'approved'
            ) person ON person.since <= c."startsAt" - INTERVAL '2 hours'
            JOIN "User" u ON u.id = person."userId"
            WHERE c."startsAt" > (NOW() AT TIME ZONE 'UTC') AND c."startsAt" <= (NOW() AT TIME ZONE 'UTC') + INTERVAL '2 hours'
                AND u."telegramChatId" IS NOT NULL AND u."telegramBlockedAt" IS NULL
            ORDER BY 1
            ON CONFLICT (id) DO NOTHING
        `.catch((error: Error) => {
            this.logger.warn(`Reminders will try again: ${error.message}`);
            Sentry.captureException(error, { tags: { job: 'reminders' } });
        });
    }
}
