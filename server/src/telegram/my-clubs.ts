import { Injectable, NotFoundException } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Composer, InlineKeyboard } from 'grammy';
import { LeaveClubCommand } from '../applications/commands/leave-club.command.js';
import type { ClubDetails, ClubListItem } from '../clubs/clubs.model.js';
import { MeService } from '../me/me.service.js';
import { Apply } from './apply.js';
import { answerPress, botNameOf, changeMessage, type BotContext } from './context.js';
import { findClub } from './find-club.js';
import { cut, formatClub, formatDate } from './format-club.js';
import { HostedClub } from './hosted-club.js';
import { shareButton } from './share.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

const PAGE_SIZE = 5;

const isOver = ({ startsAt, durationMin }: ClubListItem) => startsAt.getTime() + durationMin * 60_000 <= Date.now();

const toList = () => new InlineKeyboard().text(texts.toMyClubs, 'mine:page:0');

@Injectable()
export class MyClubs {
    constructor(
        private readonly commands: CommandBus,
        private readonly queries: QueryBus,
        private readonly me: MeService,
        private readonly users: TelegramUsers,
        private readonly apply: Apply,
        private readonly hosted: HostedClub,
    ) {}

    handlers() {
        const composer = new Composer<BotContext>();
        const chat = composer.chatType('private');

        chat.hears(texts.myClubs, async (ctx) => {
            const user = await this.users.find(ctx.from.id);

            if (!user) return ctx.reply(texts.startFirst);

            const { text, buttons } = await this.list(user.id, 0);

            await ctx.reply(text, { reply_markup: buttons });
            ctx.session = undefined; // the user has left an unfinished question
        });

        chat.callbackQuery(/^mine:(page|open|leave|left):([\w-]+)$/, async (ctx) => {
            const [, action, value] = ctx.match;
            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            const { text, buttons } = await this.view(action, value, user.id, botNameOf(ctx));

            await changeMessage(ctx, text, { reply_markup: buttons, link_preview_options: { is_disabled: true } });
            await answerPress(ctx);
        });

        return composer;
    }

    async openById(clubId: string, userId: string, botName: string) {
        const club = await findClub(this.queries, clubId, userId);

        return club ? this.open(club, userId, botName) : { text: texts.clubDeleted, buttons: toList() };
    }

    private async view(action: string, value: string, userId: string, botName: string) {
        if (action === 'page') return this.list(userId, Number(value) || 0);
        if (action === 'left') return this.leave(value, userId);
        if (action === 'open') return this.openById(value, userId, botName);

        const club = await findClub(this.queries, value, userId);

        if (!club) return { text: texts.clubDeleted, buttons: toList() };
        if (club.myStatus !== 'approved') return { text: texts.notMember, buttons: toList() };

        const buttons = new InlineKeyboard().text(texts.leaveYes, `mine:left:${club.id}`).text(texts.cancel, `mine:open:${club.id}`);

        return { text: texts.confirmLeave(cut(club.title, 100)), buttons };
    }

    private async list(userId: string, wantedPage: number) {
        const clubs = await this.findMine(userId);

        if (!clubs.length) return { text: texts.noMyClubs, buttons: undefined };

        const page = Math.min(wantedPage, Math.ceil(clubs.length / PAGE_SIZE) - 1); // the list may be shorter than before
        const shown = clubs.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
        const buttons = new InlineKeyboard();

        for (const club of shown) buttons.text(cut(club.title, 40), `mine:open:${club.id}`).row();

        if (page > 0) buttons.text(texts.back, `mine:page:${page - 1}`);
        if ((page + 1) * PAGE_SIZE < clubs.length) buttons.text(texts.next, `mine:page:${page + 1}`);

        const lines = shown.map((club) => `${cut(club.title, 100)}\n${formatDate(club.startsAt)}\n${texts.myStatus[club.myStatus as keyof typeof texts.myStatus]}`);

        return { text: [texts.myClubs, ...lines].join('\n\n'), buttons };
    }

    private async open(club: ClubDetails, userId: string, botName: string) {
        if (club.myStatus === 'host') return this.hosted.show(club, userId, botName);

        const buttons = new InlineKeyboard();

        if (club.myStatus === 'approved') buttons.text(texts.leave, `mine:leave:${club.id}`).row();
        else if (club.startsAt > new Date()) {
            const button = await this.apply.buttonFor(club, userId);

            if (button) buttons.add(button).row();
        }

        if (club.startsAt > new Date()) buttons.add(shareButton(botName, club)).row();

        return { text: formatClub(club), buttons: buttons.append(toList()) };
    }

    private async leave(clubId: string, userId: string) {
        await this.commands.execute(new LeaveClubCommand(clubId, userId)).catch((error: unknown) => {
            if (!(error instanceof NotFoundException)) throw error;
        });

        return { text: texts.notMember, buttons: toList() };
    }

    // The hosted club first, also when it is over: it must be deleted before the user can host again.
    // The others stay until they are over, so a member who is late can find the place.
    private async findMine(userId: string) {
        const { hostedClubId } = await this.me.findMe(userId);
        const hosted = hostedClubId ? await findClub(this.queries, hostedClubId, userId) : undefined;

        const joined = (await this.me.findAllApplications(userId))
            .map(({ club }) => club)
            .filter((club) => club.myStatus !== 'declined' && !isOver(club))
            .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

        return hosted ? [hosted, ...joined] : joined;
    }
}
