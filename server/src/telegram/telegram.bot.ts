import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { Bot, BotError, GrammyError, session, type NextFunction } from 'grammy';
import type { Update } from 'grammy/types';
import { CacheService } from '../cache/cache.service.js';
import { telegramLimited } from '../metrics/metrics.js';
import { Apply } from './apply.js';
import { answerPress, BAD_REQUEST, type BotContext, type Conversation } from './context.js';
import { EditClub } from './edit-club.js';
import { FindClubs } from './find-clubs.js';
import { Host } from './host.js';
import { HostedClub } from './hosted-club.js';
import { menu } from './menu.js';
import { MyClubs } from './my-clubs.js';
import { Profile } from './profile.js';
import { Review } from './review.js';
import { SignUp } from './sign-up.js';
import { texts } from './texts.js';

const FORBIDDEN = 403; 
export const UPDATES_PER_MINUTE = 60; // for one user
const CONVERSATION_SECONDS = 60 * 60;

@Injectable()
export class TelegramBot {
    private readonly logger = new Logger(TelegramBot.name);
    private bot?: Bot<BotContext>;

    constructor(
        private readonly cache: CacheService,
        private readonly signUp: SignUp,
        private readonly findClubs: FindClubs,
        private readonly myClubs: MyClubs,
        private readonly profile: Profile,
        private readonly host: Host,
        private readonly hostedClub: HostedClub,
        private readonly editClub: EditClub,
        private readonly apply: Apply,
        private readonly review: Review,
    ) {}

    async handle(update: Update): Promise<void> {
        const bot = this.bot ??= this.create();

        // Not bot.init(): it tries forever while Telegram cannot be reached.
        if (!bot.isInited()) bot.botInfo = await bot.api.getMe();

        try {
            await bot.handleUpdate(update);
        } catch (error) {
            const cause = error instanceof BotError ? error.error : error;

            if (!(cause instanceof GrammyError)) throw cause;

            if (cause.error_code === FORBIDDEN) {
                this.logger.log(`Update ${update.update_id}: the user cannot be answered`);
            } else if (cause.error_code === BAD_REQUEST) {
                // The same answer would be refused again, and Telegram would repeat the update for hours.
                this.logger.error(`Update ${update.update_id}: Telegram refused the answer: ${cause.message}`);
                Sentry.captureException(cause);
            } else {
                throw cause;
            }
        }
    }

    private create() {
        const bot = new Bot<BotContext>(process.env.TELEGRAM_BOT_TOKEN as string, {
            client: { apiRoot: process.env.TELEGRAM_API_URL, timeoutSeconds: 10 },
        });

        const chat = bot.chatType('private');

        chat.use((ctx, next) => this.limit(ctx, ctx.from.id, next));

        // Saved only after everything below has worked, so a failed update starts again from the same point.
        chat.use(session<Conversation | undefined, BotContext>({
            prefix: 'telegram:session:',
            initial: () => undefined,
            storage: {
                read: (key) => this.cache.read<Conversation>(key),
                write: (key, value) => this.cache.save(key, value, CONVERSATION_SECONDS),
                delete: (key) => this.cache.forget(key),
            },
        }));

        chat.command('help', (ctx) => ctx.reply(texts.help, { reply_markup: menu }));
        chat.command('privacy', (ctx) => ctx.reply(texts.privacy(), { link_preview_options: { is_disabled: true } }));
        chat.command('cancel', async (ctx) => {
            await ctx.reply(ctx.session ? texts.cancelled : texts.nothingToCancel);
            ctx.session = undefined;
        });

        chat.use(this.signUp.handlers());
        // The menu buttons come before apply: they are not a message to an organizer.
        // Host comes before profile: its menu button is not a city.
        chat.use(this.findClubs.handlers());
        chat.use(this.myClubs.handlers());
        chat.use(this.host.handlers());
        chat.use(this.hostedClub.handlers());
        chat.use(this.profile.handlers());
        // After all menu buttons too: they are not a new name for a club.
        chat.use(this.editClub.handlers());
        chat.use(this.apply.handlers());
        chat.use(this.review.handlers());

        // Must stay last: whatever nobody above has answered.
        chat.on('callback_query', (ctx) => answerPress(ctx, texts.oldButton));
        chat.on('message', (ctx) => ctx.reply(texts.unknown));

        return bot;
    }

    // Counted in Redis, so all servers share the limit. An update that is too much counts as done.
    private async limit(ctx: BotContext, userId: number, next: NextFunction) {
        if (process.env.THROTTLE_DISABLED === 'true') return next();

        const { count } = await this.cache.count(`throttle:telegram:${userId}`, 60_000);

        if (count <= UPDATES_PER_MINUTE) return next();

        telegramLimited.inc();

        if (ctx.callbackQuery) await answerPress(ctx, texts.tooMany);
        else if (count === UPDATES_PER_MINUTE + 1) await ctx.reply(texts.tooMany); // once, not for every message
    }
}
