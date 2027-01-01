import { Injectable, NotFoundException } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Composer, InlineKeyboard } from 'grammy';
import { ClubStartedException } from '../applications/applications.errors.js';
import { ClubInPastException, TooFewSeatsException } from '../clubs/clubs.errors.js';
import { EditClubCommand } from '../clubs/commands/edit-club.command.js';
import { readAnswer, readInterests, type ClubDraft, type Progress, type Question } from './club-draft.js';
import { answerPress, cleanText, showMessage, type BotContext } from './context.js';
import { findClub } from './find-club.js';
import { formatClub } from './format-club.js';
import { hostButtons } from './keyboards/host-buttons.js';
import { interestButtons } from './keyboards/interest-buttons.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

type Field = keyof typeof texts.editFields;

// Changes one thing of a club at a time, with the same questions as for a new club.
@Injectable()
export class EditClub {
    constructor(
        private readonly commands: CommandBus,
        private readonly queries: QueryBus,
        private readonly users: TelegramUsers,
    ) {}

    handlers() {
        const composer = new Composer<BotContext>();
        const chat = composer.chatType('private');

        chat.callbackQuery(/^edit:(\w+):([\w-]+)$/, async (ctx, next) => {
            const [, action, clubId] = ctx.match;
            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            if (action === 'menu') {
                await this.menu(ctx, clubId, user.id, texts.editClub);
            } else if (!Object.hasOwn(texts.editFields, action)) {
                return next();
            } else {
                const club = await this.canEdit(ctx, clubId, user.id);

                if (club) await this.ask(ctx, clubId, action as Field, { interestIds: await this.idsOf(club.interests) });
            }

            await answerPress(ctx);
        });

        chat.callbackQuery(/^set:(\w+):(.+)$/, async (ctx, next) => {
            const { session } = ctx;
            const user = await this.users.find(ctx.from.id);

            if (!user || session?.step !== 'edit club' || session.question !== ctx.match[1]) return next();

            await this.answer(ctx, session, ctx.match[2], user.id);
            await answerPress(ctx);
        });

        chat.on('message', async (ctx, next) => {
            const { session } = ctx;
            const text = ctx.message.text;

            if (session?.step !== 'edit club' || text?.startsWith('/')) return next();

            const user = await this.users.find(ctx.from.id);

            if (!user) return next();
            if (!text) return this.ask(ctx, session.clubId, session.question, session, texts.onlyText);

            return this.answer(ctx, session, cleanText(text), user.id);
        });

        return composer;
    }

    // The club with a button for everything that can change.
    private async menu(ctx: BotContext, clubId: string, userId: string, title: string) {
        const club = await this.canEdit(ctx, clubId, userId);

        if (!club) return;

        const fields = Object.entries(texts.editFields).map(([field, label]) => InlineKeyboard.text(label, `edit:${field}:${clubId}`));
        const buttons = InlineKeyboard.from([fields]).toFlowed(2).row().text(texts.toClub, `mine:open:${clubId}`);

        await showMessage(ctx, `${title}\n\n${formatClub(club)}`, buttons);
        ctx.session = undefined;
    }

    // The club, or nothing after telling the user why it cannot change.
    private async canEdit(ctx: BotContext, clubId: string, userId: string) {
        const club = await findClub(this.queries, clubId, userId);

        if (club?.myStatus === 'host' && club.startsAt > new Date()) return club;

        if (club?.myStatus === 'host') await showMessage(ctx, texts.clubStarted, new InlineKeyboard().text(texts.toClub, `mine:open:${clubId}`));
        else await showMessage(ctx, texts.notHosting, new InlineKeyboard().text(texts.toMyClubs, 'mine:page:0'));

        ctx.session = undefined;

        return undefined;
    }

    private async idsOf(names: string[]) {
        return (await this.users.interests()).filter(({ name }) => names.includes(name)).map(({ id }) => id);
    }

    private async ask(ctx: BotContext, clubId: string, question: Question, { day, interestIds = [] }: Progress, problem?: string) {
        const text = texts.hostQuestions[question]();
        const buttons = question === 'interestIds'
            ? interestButtons(await this.users.interests(), interestIds, 'set:interestIds')
            : hostButtons(question, { day }, new Date(), 'set') ?? new InlineKeyboard();

        await showMessage(ctx, problem ? `${problem}\n\n${text}` : text, buttons.row().text(texts.cancel, `edit:menu:${clubId}`));
        ctx.session = { step: 'edit club', clubId, question, day, interestIds };
    }

    private async answer(ctx: BotContext, { clubId, question, day, interestIds = [] }: { clubId: string; question: Question } & Progress, text: string, userId: string) {
        const result = question === 'interestIds' ? readInterests(text, interestIds, await this.users.interests()) : readAnswer(question, text, { day });

        if ('problem' in result) return this.ask(ctx, clubId, question, { day, interestIds }, result.problem);
        if ('chosen' in result) return this.ask(ctx, clubId, question, { interestIds: result.chosen });

        const { day: newDay, ...changes } = result.answer;

        if (question === 'day' && !changes.startsAt) return this.ask(ctx, clubId, 'startsAt', { day: newDay });

        return this.save(ctx, clubId, changes, userId);
    }

    private async save(ctx: BotContext, clubId: string, changes: Omit<ClubDraft, 'day'>, userId: string) {
        try {
            await this.commands.execute(new EditClubCommand(clubId, userId, changes));
        } catch (error) {
            if (error instanceof ClubInPastException) return this.ask(ctx, clubId, 'day', {}, texts.dateInPast);
            if (error instanceof TooFewSeatsException) return this.ask(ctx, clubId, 'seatsTotal', {}, texts.tooFewSeats(error.taken));
            // Started or closed meanwhile: the menu says so.
            if (!(error instanceof ClubStartedException) && !(error instanceof NotFoundException)) throw error;
        }

        return this.menu(ctx, clubId, userId, texts.clubSaved);
    }
}
