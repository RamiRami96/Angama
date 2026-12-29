import { Injectable, NotFoundException } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { maxLength } from 'class-validator';
import { Composer, InlineKeyboard } from 'grammy';
import { AlreadyAppliedException, ClubFullException, ClubStartedException, OwnClubException } from '../applications/applications.errors.js';
import { ApplyToClubCommand, MESSAGE_MAX } from '../applications/commands/apply-to-club.command.js';
import { WithdrawApplicationCommand } from '../applications/commands/withdraw-application.command.js';
import type { ClubListItem } from '../clubs/clubs.model.js';
import { FindClubQuery } from '../clubs/queries/find-club.query.js';
import { MeService } from '../me/me.service.js';
import { answerPress, changeMessage, cleanText, type BotContext } from './context.js';
import { cut } from './format-club.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

// Why the club cannot be joined. Anything else is a real error.
function reasonOf(error: unknown) {
    if (error instanceof NotFoundException) return texts.clubDeleted;
    if (error instanceof ClubStartedException) return texts.clubStarted;
    if (error instanceof ClubFullException) return texts.clubFull;
    if (error instanceof OwnClubException) return texts.myStatus.host;

    throw error;
}

const withdrawButton = (requestId: string) => InlineKeyboard.text(texts.withdraw, `request:withdraw:${requestId}`);

@Injectable()
export class Apply {
    constructor(
        private readonly commands: CommandBus,
        private readonly queries: QueryBus,
        private readonly me: MeService,
        private readonly users: TelegramUsers,
    ) {}

    // The button under a club. For the user only: the command checks everything again.
    async buttonFor(club: ClubListItem, userId: string) {
        if (club.myStatus === 'none' && club.seatsTaken < club.seatsTotal) return InlineKeyboard.text(texts.apply, `apply:start:${club.id}`);

        const request = club.myStatus === 'pending' ? await this.findRequest(club.id, userId) : undefined;

        return request && withdrawButton(request.id);
    }

    handlers() {
        const composer = new Composer<BotContext>();
        const chat = composer.chatType('private');

        chat.callbackQuery(/^apply:start:([\w-]+)$/, async (ctx) => {
            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            const club = await this.findClub(ctx.match[1], user.id);
            const reason = this.whyNot(club);

            if (!club || reason) return answerPress(ctx, reason);

            const title = cut(club.title, 100);

            await ctx.reply(texts.askMessage(title), { reply_markup: new InlineKeyboard().text(texts.skip, `apply:skip:${club.id}`) });
            await answerPress(ctx);
            ctx.session = { step: 'message', clubId: club.id, title };
        });

        chat.callbackQuery(/^apply:skip:([\w-]+)$/, async (ctx, next) => {
            const { session } = ctx;

            if (session?.step !== 'message' || session.clubId !== ctx.match[1]) return next();

            await this.confirm(ctx, session.clubId, session.title, '');
            await answerPress(ctx);
        });

        chat.callbackQuery('apply:cancel', async (ctx) => {
            await changeMessage(ctx, texts.cancelled);
            await answerPress(ctx);
            ctx.session = undefined;
        });

        chat.callbackQuery(/^apply:send:([\w-]+)$/, async (ctx, next) => {
            const { session } = ctx;
            const user = await this.users.find(ctx.from.id);

            if (!user || session?.step !== 'confirm' || session.clubId !== ctx.match[1]) return next();

            const { clubId, title, message } = session;

            try {
                await this.commands.execute(new ApplyToClubCommand(clubId, user.id, message));
                await this.showRequest(ctx, clubId, title, user.id);
            } catch (error) {
                // Also when this press runs again after Telegram failed: the request is there, so show it.
                if (error instanceof AlreadyAppliedException) await this.showRequest(ctx, clubId, title, user.id);
                else await changeMessage(ctx, reasonOf(error));
            }

            await answerPress(ctx);
            ctx.session = undefined;
        });

        chat.callbackQuery(/^request:withdraw:([\w-]+)$/, async (ctx) => {
            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            const text = await this.commands.execute(new WithdrawApplicationCommand(ctx.match[1], user.id)).then(
                () => texts.withdrawn,
                (error: unknown) => {
                    if (error instanceof NotFoundException) return texts.cannotWithdraw;

                    throw error;
                },
            );

            await changeMessage(ctx, text);
            await answerPress(ctx);
        });

        chat.on('message', async (ctx, next) => {
            const { session } = ctx;
            const text = ctx.message.text;

            if ((session?.step !== 'message' && session?.step !== 'confirm') || text?.startsWith('/')) return next();
            if (!text) return ctx.reply(texts.onlyText);

            const message = cleanText(text);

            if (!maxLength(message, MESSAGE_MAX)) return ctx.reply(texts.messageTooLong);

            return this.confirm(ctx, session.clubId, session.title, message);
        });

        return composer;
    }

    private async confirm(ctx: BotContext, clubId: string, title: string, message: string) {
        await ctx.reply(texts.confirmRequest(title, message), {
            reply_markup: new InlineKeyboard().text(texts.send, `apply:send:${clubId}`).text(texts.cancel, 'apply:cancel'),
            link_preview_options: { is_disabled: true },
        });
        ctx.session = { step: 'confirm', clubId, title, message };
    }

    private async showRequest(ctx: BotContext, clubId: string, title: string, userId: string) {
        const request = await this.findRequest(clubId, userId);

        if (request?.status === 'pending') {
            await changeMessage(ctx, texts.requestSent(title), { reply_markup: InlineKeyboard.from([[withdrawButton(request.id)]]) });
        } else {
            await changeMessage(ctx, request ? texts.myStatus[request.status as 'approved' | 'declined'] : texts.cannotWithdraw);
        }
    }

    private async findRequest(clubId: string, userId: string) {
        return (await this.me.findAllApplications(userId)).find(({ club }) => club.id === clubId);
    }

    private async findClub(id: string, userId: string) {
        return this.queries.execute(new FindClubQuery(id, userId)).catch((error: unknown) => {
            if (error instanceof NotFoundException) return undefined;

            throw error;
        });
    }

    // Only to answer before the user writes a message. The command decides.
    private whyNot(club: ClubListItem | undefined) {
        if (!club) return texts.clubDeleted;
        if (club.myStatus !== 'none') return texts.myStatus[club.myStatus as keyof typeof texts.myStatus];
        if (club.startsAt <= new Date()) return texts.clubStarted;
        if (club.seatsTaken >= club.seatsTotal) return texts.clubFull;

        return undefined;
    }
}
