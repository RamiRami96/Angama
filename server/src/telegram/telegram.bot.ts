import { Injectable, Logger } from '@nestjs/common';
import { Bot, BotError, GrammyError } from 'grammy';
import type { Update } from 'grammy/types';
import { texts } from './texts.js';

const FORBIDDEN = 403; // the user blocked the bot or deleted the account

@Injectable()
export class TelegramBot {
    private readonly logger = new Logger(TelegramBot.name);
    private bot?: Bot;

    async handle(update: Update): Promise<void> {
        const bot = this.bot ??= this.create();

        // Not bot.init(): it tries forever while Telegram cannot be reached.
        if (!bot.isInited()) bot.botInfo = await bot.api.getMe();

        try {
            await bot.handleUpdate(update);
        } catch (error) {
            const cause = error instanceof BotError ? error.error : error;

            if (!(cause instanceof GrammyError) || cause.error_code !== FORBIDDEN) throw cause;

            this.logger.log(`Update ${update.update_id}: the user cannot be answered`);
        }
    }

    private create() {
        const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN as string, {
            client: { apiRoot: process.env.TELEGRAM_API_URL, timeoutSeconds: 10 },
        });

        bot.chatType('private').command('start', (ctx) => ctx.reply(texts.start));

        return bot;
    }
}
