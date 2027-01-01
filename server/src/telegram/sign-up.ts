import { Injectable } from '@nestjs/common';
import { Composer } from 'grammy';
import { isValidName } from '../common/validation.js';
import { answerPress, botNameOf, changeMessage, cleanLine, type BotContext } from './context.js';
import { interestButtons } from './keyboards/interest-buttons.js';
import { menu } from './menu.js';
import { MyClubs } from './my-clubs.js';
import { clubInLink } from './share.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

// Creates the account: a name, if the one from Telegram does not fit, and interests.
@Injectable()
export class SignUp {
    constructor(
        private readonly users: TelegramUsers,
        private readonly myClubs: MyClubs,
    ) {}

    handlers() {
        const composer = new Composer<BotContext>();
        const chat = composer.chatType('private');

        chat.command('start', async (ctx) => {
            const user = await this.users.comeBack(ctx.from.id, ctx.chatId);
            const clubId = clubInLink(ctx.match);

            if (user) {
                if (clubId) await this.showClub(ctx, clubId, user.id);
                else await ctx.reply(texts.welcomeBack(user.name), { reply_markup: menu });

                ctx.session = undefined;
                return;
            }

            const name = cleanLine(ctx.from.first_name);

            if (isValidName(name)) return this.askInterests(ctx, name, clubId);

            await ctx.reply(texts.askName);
            ctx.session = { step: 'name', clubId };
        });

        chat.callbackQuery(/^interest:(on|off):(\d{1,9})$/, async (ctx, next) => {
            const { session } = ctx;
            const interests = await this.users.interests();
            const id = Number(ctx.match[2]);

            if ((session?.step !== 'interests' && session?.step !== 'edit interests') || !interests.some((interest) => interest.id === id)) return next();

            const others = session.interestIds.filter((one) => one !== id);
            session.interestIds = ctx.match[1] === 'on' ? [...others, id] : others;

            await changeMessage(ctx, session.step === 'interests' ? texts.askInterests : texts.editInterests, { reply_markup: interestButtons(interests, session.interestIds) });
            await answerPress(ctx);
        });

        chat.callbackQuery('interest:done', async (ctx, next) => {
            const { session } = ctx;

            if (session?.step !== 'interests') return next();
            if (!session.interestIds.length) return answerPress(ctx, texts.chooseInterest);

            const { name, interestIds, clubId } = session;
            const user = await this.users.create({ telegramId: ctx.from.id, chatId: ctx.chatId, name, interestIds });
            const chosen = (await this.users.interests()).filter(({ id }) => interestIds.includes(id));

            await changeMessage(ctx, texts.interestsSaved(chosen.map((interest) => interest.name)));
            await ctx.reply(texts.welcome(user.name), { reply_markup: menu });
            if (clubId) await this.showClub(ctx, clubId, user.id);
            await answerPress(ctx);
            ctx.session = undefined;
        });

        chat.on('message', async (ctx, next) => {
            const { session } = ctx;
            const text = ctx.message.text ?? '';

            if (text.startsWith('/')) return next();
            if (session?.step === 'interests') return this.askInterests(ctx, session.name, session.clubId, session.interestIds);
            if (session?.step !== 'name') return next();

            const name = cleanLine(text);

            if (!isValidName(name)) return ctx.reply(texts.badName);

            return this.askInterests(ctx, name, session.clubId);
        });

        return composer;
    }

    private async askInterests(ctx: BotContext, name: string, clubId?: string, interestIds: number[] = []) {
        await ctx.reply(texts.askInterests, { reply_markup: interestButtons(await this.users.interests(), interestIds) });
        ctx.session = { step: 'interests', name, interestIds, clubId };
    }

    private async showClub(ctx: BotContext, clubId: string, userId: string) {
        const { text, buttons } = await this.myClubs.openById(clubId, userId, botNameOf(ctx));

        await ctx.reply(text, { reply_markup: buttons, link_preview_options: { is_disabled: true } });
    }
}
