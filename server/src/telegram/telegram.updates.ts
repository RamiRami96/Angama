import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Update } from 'grammy/types';
import { CacheService } from '../cache/cache.service.js';
import { telegramUpdates } from '../metrics/metrics.js';
import { TelegramBot } from './telegram.bot.js';

const LOCK_MS = 60_000; // must be longer than handling one update can take. Only a crashed server keeps a lock this long
const WAIT_MS = 5_000;
const REMEMBER_SECONDS = 48 * 60 * 60; // Telegram keeps an update for 24 hours

const chatOf = ({ message, callback_query: button, update_id: id }: Update) =>
    message?.chat.id ?? button?.message?.chat.id ?? button?.from.id ?? `update-${id}`;

// Runs each update once, and the updates of one chat one at a time, however many servers there are.
@Injectable()
export class TelegramUpdates {
    private readonly logger = new Logger(TelegramUpdates.name);

    constructor(
        private readonly cache: CacheService,
        private readonly bot: TelegramBot,
    ) {}

    async handle(update: Update): Promise<void> {
        const stop = telegramUpdates.startTimer();

        try {
            stop({ result: await this.handleOnce(update) });
        } catch (error) {
            stop({ result: 'failed' });
            throw error;
        }
    }

    private async handleOnce(update: Update): Promise<'done' | 'repeated'> {
        const release = await this.cache.lock(`telegram:lock:${chatOf(update)}`, LOCK_MS, WAIT_MS);

        if (!release) throw new ServiceUnavailableException('This chat is busy');

        try {
            const done = `telegram:done:${update.update_id}`;

            if (await this.cache.isMarked(done)) {
                this.logger.log(`Update ${update.update_id} came again, skipped`);
                return 'repeated';
            }

            await this.bot.handle(update);

            // Only now: an update that failed must be able to run again.
            await this.cache.mark(done, REMEMBER_SECONDS);
            this.logger.log(`Update ${update.update_id} done`);

            return 'done';
        } catch (error) {
            this.logger.warn(`Update ${update.update_id} failed, Telegram will send it again: ${(error as Error).message}`);
            throw error;
        } finally {
            await release();
        }
    }
}
