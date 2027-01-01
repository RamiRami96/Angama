import { Injectable } from '@nestjs/common';
import { Composer, InlineKeyboard } from 'grammy';
import { isValidCity, isValidName } from '../common/validation.js';
import { MeService } from '../me/me.service.js';
import { answerPress, changeMessage, cleanLine, type BotContext } from './context.js';
import { interestButtons } from './keyboards/interest-buttons.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

@Injectable()
export class Profile {
    constructor(
        private readonly me: MeService,
        private readonly users: TelegramUsers,
    ) {}

    handlers() {
        const composer = new Composer<BotContext>();
        const chat = composer.chatType('private');

        chat.hears(texts.profile, async (ctx) => {
            const user = await this.users.find(ctx.from.id);

            if (!user) return ctx.reply(texts.startFirst);

            const { text, buttons } = await this.show(user.id);

            await ctx.reply(text, { reply_markup: buttons });
            ctx.session = undefined; // the user has left an unfinished question
        });

        chat.callbackQuery('me:deleted', async (ctx) => {
            const user = await this.users.find(ctx.from.id);

            if (user) await this.me.delete(user.id);

            await changeMessage(ctx, texts.accountDeleted);
            await ctx.reply(texts.startAgain, { reply_markup: { remove_keyboard: true } });
            await answerPress(ctx);
            ctx.session = undefined;
        });

        chat.callbackQuery(/^me:(show|name|city|interests|delete)$/, async (ctx) => {
            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            switch (ctx.match[1]) {
                case 'show': {
                    const { text, buttons } = await this.show(user.id);
                    await changeMessage(ctx, text, { reply_markup: buttons });
                    break;
                }
                case 'name':
                    await ctx.reply(texts.askNewName);
                    ctx.session = { step: 'edit name' };
                    break;
                case 'city':
                    await ctx.reply(texts.askCity);
                    ctx.session = { step: 'city' };
                    break;
                case 'interests': {
                    const all = await this.users.interests();
                    const { interests } = await this.me.findMe(user.id);
                    const interestIds = all.filter(({ name }) => interests.includes(name)).map(({ id }) => id);

                    await changeMessage(ctx, texts.editInterests, { reply_markup: interestButtons(all, interestIds) });
                    ctx.session = { step: 'edit interests', interestIds };
                    break;
                }
                case 'delete':
                    await changeMessage(ctx, texts.confirmDelete, {
                        reply_markup: new InlineKeyboard().text(texts.deleteYes, 'me:deleted').text(texts.cancel, 'me:show'),
                    });
            }

            await answerPress(ctx);
        });

        chat.callbackQuery('interest:done', async (ctx, next) => {
            const { session } = ctx;
            const user = await this.users.find(ctx.from.id);

            if (!user || session?.step !== 'edit interests') return next();
            if (!session.interestIds.length) return answerPress(ctx, texts.chooseInterest);

            await this.me.updateInterests(user.id, session.interestIds);

            const { text, buttons } = await this.show(user.id);

            await changeMessage(ctx, text, { reply_markup: buttons });
            await answerPress(ctx);
            ctx.session = undefined;
        });

        chat.on('message', async (ctx, next) => {
            const step = ctx.session?.step;
            const text = ctx.message.text ?? '';

            if ((step !== 'city' && step !== 'edit name') || text.startsWith('/')) return next();

            const user = await this.users.find(ctx.from.id);
            const value = cleanLine(text);

            if (!user) return next();

            if (step === 'city') {
                if (!isValidCity(value)) return ctx.reply(texts.badCity);

                await this.me.updateCity(user.id, value);
            } else {
                if (!isValidName(value)) return ctx.reply(texts.badName);

                await this.me.updateName(user.id, value);
            }

            const profile = await this.show(user.id);

            await ctx.reply(profile.text, { reply_markup: profile.buttons });
            ctx.session = undefined;
        });

        return composer;
    }

    private async show(userId: string) {
        const { name, city, interests } = await this.me.findMe(userId);

        const buttons = new InlineKeyboard()
            .text(texts.editName, 'me:name').text(texts.editCity, 'me:city').row()
            .text(texts.editInterestsButton, 'me:interests').row()
            .text(texts.deleteAccount, 'me:delete');

        return { text: texts.profileText(name, city, interests), buttons };
    }
}
