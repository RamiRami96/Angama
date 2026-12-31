import { Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Composer, type InlineKeyboard } from 'grammy';
import { AlreadyHostingException, ClubInPastException } from '../clubs/clubs.errors.js';
import { CreateClubCommand } from '../clubs/commands/create-club.command.js';
import { MeService } from '../me/me.service.js';
import { isFull, nextQuestion, readAnswer, stepOf, type ClubDraft, type FullDraft } from './club-draft.js';
import { answerPress, botNameOf, changeMessage, cleanText, type BotContext } from './context.js';
import { findClub } from './find-club.js';
import { formatClub } from './format-club.js';
import { HostedClub } from './hosted-club.js';
import { hostButtons, summaryButtons } from './keyboards/host-buttons.js';
import { isMenuButton } from './menu.js';
import { TelegramUsers, type TelegramUser } from './telegram.users.js';
import { texts } from './texts.js';

// Asks for a new club step by step and publishes it.
@Injectable()
export class Host {
    constructor(
        private readonly commands: CommandBus,
        private readonly queries: QueryBus,
        private readonly me: MeService,
        private readonly users: TelegramUsers,
        private readonly hosted: HostedClub,
    ) {}

    handlers() {
        const composer = new Composer<BotContext>();
        const chat = composer.chatType('private');

        chat.hears(texts.host, async (ctx) => {
            const user = await this.users.find(ctx.from.id);

            if (!user) return ctx.reply(texts.startFirst);

            if (!await this.showHosted(ctx, texts.alreadyHosting, user.id)) return this.ask(ctx, ctx.update.update_id, {}, user);

            ctx.session = undefined;
        });

        chat.callbackQuery(/^host:(again|cancel):(\d+)$/, async (ctx, next) => {
            const { session } = ctx;
            const user = await this.users.find(ctx.from.id);

            if (!user || session?.step !== 'host' || session.id !== Number(ctx.match[2])) return next();

            if (ctx.match[1] === 'again') {
                await this.ask(ctx, ctx.update.update_id, {}, user);
            } else {
                await this.show(ctx, texts.cancelled);
                ctx.session = undefined;
            }

            await answerPress(ctx);
        });

        chat.callbackQuery(/^host:publish:(\d+)$/, async (ctx, next) => {
            const { session } = ctx;
            const user = await this.users.find(ctx.from.id);

            if (!user) return next();

            if (session?.step === 'host' && session.id === Number(ctx.match[1]) && isFull(session.draft)) {
                await this.publish(ctx, session.id, session.draft, user);
                return answerPress(ctx);
            }

            // Pressed twice: the first press has already created the club.
            if (!await this.showHosted(ctx, texts.alreadyHosting, user.id)) return next();

            await answerPress(ctx);
        });

        chat.callbackQuery(/^host:(\w+):(.+)$/, async (ctx, next) => {
            const { session } = ctx;
            const user = await this.users.find(ctx.from.id);

            if (!user || session?.step !== 'host' || nextQuestion(session.draft) !== ctx.match[1]) return next();

            await this.answer(ctx, session.id, session.draft, ctx.match[2], user);
            await answerPress(ctx);
        });

        chat.on('message', async (ctx, next) => {
            const { session } = ctx;
            const text = ctx.message.text;

            if (session?.step !== 'host' || text?.startsWith('/') || isMenuButton(text)) return next();

            const user = await this.users.find(ctx.from.id);

            if (!user) return next();
            if (!text) return this.ask(ctx, session.id, session.draft, user, texts.onlyText);

            return this.answer(ctx, session.id, session.draft, cleanText(text), user);
        });

        return composer;
    }

    private async answer(ctx: BotContext, id: number, draft: ClubDraft, text: string, user: TelegramUser) {
        const question = nextQuestion(draft);

        if (!question) return this.ask(ctx, id, draft, user); // the summary waits for a button

        const result = readAnswer(question, text, draft);

        if ('problem' in result) return this.ask(ctx, id, draft, user, result.problem);

        return this.ask(ctx, id, { ...draft, ...result.answer }, user);
    }

    // The next question, or the summary after the last one.
    private async ask(ctx: BotContext, id: number, draft: ClubDraft, user: TelegramUser, problem?: string) {
        const question = nextQuestion(draft);
        const text = isFull(draft)
            ? `${texts.checkClub}\n\n${this.preview(draft, user)}`
            : `${stepOf(question!)}\n${texts.hostQuestions[question!]()}`;

        await this.show(ctx, problem ? `${problem}\n\n${text}` : text, question ? hostButtons(question, draft) : summaryButtons(id));
        ctx.session = { step: 'host', id, draft };
    }

    private async publish(ctx: BotContext, id: number, draft: FullDraft, user: TelegramUser) {
        let title: string = texts.published;

        try {
            await this.commands.execute(new CreateClubCommand(user.id, { ...draft, interests: [] }));
        } catch (error) {
            if (error instanceof ClubInPastException) {
                return this.ask(ctx, id, { ...draft, day: undefined, startsAt: undefined }, user, texts.dateInPast);
            }

            // Also when this press runs again after Telegram failed: the club is there, so show it.
            if (!(error instanceof AlreadyHostingException)) throw error;

            title = texts.alreadyHosting;
        }

        await this.showHosted(ctx, title, user.id);
        ctx.session = undefined;
    }

    // Exactly what other users will see.
    private preview(draft: FullDraft, user: TelegramUser) {
        return formatClub({ ...draft, startsAt: new Date(draft.startsAt), seatsTaken: 0, myStatus: 'none', organizer: user });
    }

    // False when the user hosts no club.
    private async showHosted(ctx: BotContext, title: string, userId: string) {
        const { hostedClubId } = await this.me.findMe(userId);
        const club = hostedClubId ? await findClub(this.queries, hostedClubId, userId) : undefined;

        if (!club) return false;

        const { text, buttons } = await this.hosted.show(club, userId, botNameOf(ctx));

        await this.show(ctx, `${title}\n\n${text}`, buttons);

        return true;
    }

    // A press changes its own message, a typed answer gets a new one.
    private async show(ctx: BotContext, text: string, buttons?: InlineKeyboard) {
        const other = { reply_markup: buttons, link_preview_options: { is_disabled: true } };

        if (ctx.callbackQuery) await changeMessage(ctx, text, other);
        else await ctx.reply(text, other);
    }
}
