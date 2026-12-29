import { Injectable } from '@nestjs/common';
import { Composer, InlineKeyboard } from 'grammy';
import { answerPress, changeMessage, type BotContext } from './context.js';
import { menu } from './menu.js';
import { isValidName, TelegramUsers, type Interest } from './telegram.users.js';
import { texts } from './texts.js';

const cleanName = (name: string) => name.replaceAll('\0', '').trim(); // PostgreSQL cannot store \0

// A button says what to do, not "switch": the same press can come twice.
function interestButtons(interests: Interest[], chosen: number[]) {
    const buttons = interests.map(({ id, name }) => chosen.includes(id)
        ? InlineKeyboard.text(`✅ ${name}`, `interest:off:${id}`)
        : InlineKeyboard.text(name, `interest:on:${id}`));

    return InlineKeyboard.from([buttons]).toFlowed(2).row().text(texts.done, 'interest:done');
}

// Creates the account: a name, if the one from Telegram does not fit, and interests.
@Injectable()
export class SignUp {
    constructor(private readonly users: TelegramUsers) {}

    handlers() {
        const composer = new Composer<BotContext>();
        const chat = composer.chatType('private');

        chat.command('start', async (ctx) => {
            const user = await this.users.comeBack(ctx.from.id, ctx.chatId);

            if (user) {
                await ctx.reply(texts.welcomeBack(user.name), { reply_markup: menu });
                ctx.session = undefined;
                return;
            }

            const name = cleanName(ctx.from.first_name);

            if (isValidName(name)) return this.askInterests(ctx, name);

            await ctx.reply(texts.askName);
            ctx.session = { step: 'name' };
        });

        chat.callbackQuery(/^interest:(on|off):(\d{1,9})$/, async (ctx, next) => {
            const { session } = ctx;
            const interests = await this.users.interests();
            const id = Number(ctx.match[2]);

            if (session?.step !== 'interests' || !interests.some((interest) => interest.id === id)) return next();

            const others = session.interestIds.filter((one) => one !== id);
            session.interestIds = ctx.match[1] === 'on' ? [...others, id] : others;

            await changeMessage(ctx, texts.askInterests, { reply_markup: interestButtons(interests, session.interestIds) });
            await answerPress(ctx);
        });

        chat.callbackQuery('interest:done', async (ctx, next) => {
            const { session } = ctx;

            if (session?.step !== 'interests') return next();
            if (!session.interestIds.length) return answerPress(ctx, texts.chooseInterest);

            const { name, interestIds } = session;
            const user = await this.users.create({ telegramId: ctx.from.id, chatId: ctx.chatId, name, interestIds });
            const chosen = (await this.users.interests()).filter(({ id }) => interestIds.includes(id));

            await changeMessage(ctx, texts.interestsSaved(chosen.map((interest) => interest.name)));
            await ctx.reply(texts.welcome(user.name), { reply_markup: menu });
            await answerPress(ctx);
            ctx.session = undefined;
        });

        chat.on('message', async (ctx, next) => {
            const { session } = ctx;
            const text = ctx.message.text ?? '';

            if (!session || text.startsWith('/')) return next();
            if (session.step === 'interests') return this.askInterests(ctx, session.name, session.interestIds);

            const name = cleanName(text);

            if (!isValidName(name)) return ctx.reply(texts.badName);

            return this.askInterests(ctx, name);
        });

        return composer;
    }

    private async askInterests(ctx: BotContext, name: string, interestIds: number[] = []) {
        await ctx.reply(texts.askInterests, { reply_markup: interestButtons(await this.users.interests(), interestIds) });
        ctx.session = { step: 'interests', name, interestIds };
    }
}
