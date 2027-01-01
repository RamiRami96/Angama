import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { Api, GrammyError, InlineKeyboard } from 'grammy';
import { setTimeout as sleep } from 'node:timers/promises';
import { telegramMessages } from '../metrics/metrics.js';
import { Db, OutboxService } from '../outbox/outbox.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequestDetailsService } from '../applications/request-details.js';
import { cut, formatDate } from './format-club.js';
import { formatRequest } from './format-request.js';
import { texts } from './texts.js';

export const TELEGRAM_QUEUE = 'telegram';

type Reminder = { userId: string; type: 'reminder'; clubId: string; startsAt: string };

// With the name of the member: the account may be gone when this is sent.
type MemberLeft = { userId: string; type: 'member_left'; clubId: string; clubTitle: string; memberName: string };

type ClubChanged = { userId: string; type: 'club_changed'; clubId: string };

export type TelegramMessage = Reminder | MemberLeft | ClubChanged | { userId: string; type: keyof typeof texts.messages; clubTitle: string; requestId?: string };

const GAP_MS = 40; // 25 messages a second. Telegram allows about 30
const MAX_WAIT_SECONDS = 10 * 60; // RabbitMQ gives a job to somebody else after 30 minutes without an answer

export const isBotOn = () => process.env.TELEGRAM_BOT_ENABLED === 'true';

const openClub = (clubId: string) => new InlineKeyboard().text(texts.openClub, `mine:open:${clubId}`);

// Messages the bot sends by itself. queue() goes inside the transaction, sendNow() after it.
@Injectable()
export class TelegramMessages {
    private readonly logger = new Logger(TelegramMessages.name);
    private api?: Api;
    private nextSendAt = 0;
    private pausedUntil = 0;

    constructor(
        private readonly prisma: PrismaService,
        private readonly outbox: OutboxService,
        private readonly requests: RequestDetailsService,
    ) {}

    async queue(message: TelegramMessage, db: Db) {
        if (isBotOn() && process.env.RABBITMQ_URL) await this.outbox.add(TELEGRAM_QUEUE, message, db);
    }

    // Only without RabbitMQ
    sendNow(message: TelegramMessage) {
        if (!isBotOn() || process.env.RABBITMQ_URL) return;

        this.deliver(message).catch((error: Error) => this.logger.error(`Could not send a message to ${message.userId}: ${error.message}`));
    }

    // Throws only when another try can help.
    async deliver(message: TelegramMessage) {
        const { userId } = message;
        const rows = await this.prisma.$queryRaw<{ chatId: bigint }[]>`
            SELECT "telegramChatId" AS "chatId" FROM "User"
            WHERE id = ${userId} AND "telegramChatId" IS NOT NULL AND "telegramBlockedAt" IS NULL
        `

        if (!rows[0]) return;

        const content = await this.contentOf(message);

        if (!content) return;

        try {
            await this.send(Number(rows[0].chatId), content.text, content.buttons);
            telegramMessages.inc({ result: 'sent' });
        } catch (error) {
            const code = error instanceof GrammyError ? error.error_code : undefined;

            telegramMessages.inc({ result: code === 403 ? 'blocked' : code === 400 ? 'refused' : 'failed' });

            if (code === 403) {
                await this.prisma.$executeRaw`UPDATE "User" SET "telegramBlockedAt" = (NOW() AT TIME ZONE 'UTC') WHERE id = ${userId}`;
                this.logger.log(`User ${userId} has blocked the bot`);
            } else if (code === 400) {
                this.logger.error(`Telegram refused a message to ${userId}, it will not be sent: ${(error as Error).message}`);
                Sentry.captureException(error, { tags: { queue: TELEGRAM_QUEUE } }); // it never gets to the dead queue
            } else {
                throw error;
            }
        }
    }

    // Read when it is sent, not when it is queued, so the free seats are right. Nothing to say if the request is gone or decided.
    private async contentOf(message: TelegramMessage): Promise<{ text: string; buttons?: InlineKeyboard } | undefined> {
        if (message.type === 'reminder') return this.reminder(message);
        if (message.type === 'club_changed') return this.clubChanged(message);

        if (message.type === 'member_left') {
            return { text: texts.memberLeft(cut(message.memberName, 50), cut(message.clubTitle, 100)), buttons: openClub(message.clubId) };
        }

        const { userId, type, clubTitle, requestId } = message;

        if (type !== 'request_received' || !requestId) return { text: texts.messages[type](cut(clubTitle, 100)) };

        const request = await this.requests.find(requestId, userId);

        return request?.status === 'pending' ? formatRequest(request) : undefined;
    }

    // Nothing to say if the club was closed or moved, has started, or the user has left it.
    private async reminder({ userId, clubId, startsAt }: Reminder) {
        const [club] = await this.prisma.$queryRaw<{ title: string; startsAt: Date; place: string }[]>`
            SELECT title, "startsAt", place FROM "Club" c
            WHERE id = ${clubId} AND "startsAt" = ${startsAt}::timestamp AND "startsAt" > (NOW() AT TIME ZONE 'UTC')
                AND ("hostId" = ${userId} OR EXISTS (
                    SELECT 1 FROM "Application" a
                    WHERE a."clubId" = c.id AND a."userId" = ${userId} AND a.status = 'approved'
                ))
        `

        return club && {
            text: `${texts.reminder(cut(club.title, 100))}\n${formatDate(club.startsAt)}\nPlace: ${cut(club.place, 100)}`,
            buttons: openClub(clubId),
        };
    }

    // What is true now, also after several changes. Nothing to say if the club was closed or has started, or the user is not in it any more.
    private async clubChanged({ userId, clubId }: ClubChanged) {
        const [club] = await this.prisma.$queryRaw<{ title: string; startsAt: Date; durationMin: number; place: string; language: string }[]>`
            SELECT c.title, c."startsAt", c."durationMin", c.place, c.language FROM "Club" c
            JOIN "Application" a ON a."clubId" = c.id AND a."userId" = ${userId} AND a.status <> 'declined'
            WHERE c.id = ${clubId} AND c."startsAt" > (NOW() AT TIME ZONE 'UTC')
        `;

        return club && {
            text: [
                texts.clubChanged(cut(club.title, 100)),
                '',
                `${formatDate(club.startsAt)} · ${club.durationMin} min`,
                `Place: ${cut(club.place, 100)}`,
                `Language: ${cut(club.language, 50)}`,
            ].join('\n'),
            buttons: openClub(clubId),
        };
    }

    private async send(chatId: number, text: string, buttons?: InlineKeyboard) {
        this.api ??= new Api(process.env.TELEGRAM_BOT_TOKEN as string, { apiRoot: process.env.TELEGRAM_API_URL, timeoutSeconds: 10 });

        for (;;) {
            await this.waitForTurn();

            try {
                await this.api.sendMessage(chatId, text, { reply_markup: buttons, link_preview_options: { is_disabled: true } });
                return;
            } catch (error) {
                const seconds = error instanceof GrammyError && error.error_code === 429 ? error.parameters.retry_after : undefined;

                if (!seconds || seconds > MAX_WAIT_SECONDS) throw error;

                this.logger.warn(`Telegram asks to wait ${seconds} seconds`);
                this.pausedUntil = Date.now() + seconds * 1000;
            }
        }
    }

    private async waitForTurn() {
        const now = Date.now();
        const turn = Math.max(now, this.nextSendAt);

        this.nextSendAt = turn + GAP_MS;
        await sleep(turn - now);

        // The limit is for the whole bot, so everybody waits, not only the message that was refused.
        while (this.pausedUntil > Date.now()) await sleep(this.pausedUntil - Date.now());
    }
}
