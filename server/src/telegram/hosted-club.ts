import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Composer, InlineKeyboard } from 'grammy';
import { ClubStartedException, NotMemberException } from '../applications/applications.errors.js';
import { RemoveMemberCommand } from '../applications/commands/remove-member.command.js';
import { FindMembersQuery } from '../applications/queries/find-members.query.js';
import { FindRequestsQuery } from '../applications/queries/find-requests.query.js';
import { RequestDetailsService, type RequestDetails } from '../applications/request-details.js';
import type { ClubListItem } from '../clubs/clubs.model.js';
import { DeleteClubCommand } from '../clubs/commands/delete-club.command.js';
import { encodeCursor } from '../common/cursor.js';
import { answerPress, changeMessage, type BotContext } from './context.js';
import { findClub } from './find-club.js';
import { cut, formatClub } from './format-club.js';
import { formatMember, formatRequestForHost } from './format-request.js';
import { shareButton } from './share.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

type View = { text: string; buttons: InlineKeyboard; answer?: string }; // answer: shown for a moment after the press

const toMyClubs = () => new InlineKeyboard().text(texts.toMyClubs, 'mine:page:0');

// The user is not the host, or the club is closed.
const ignoreNotHosting = (error: unknown) => {
    if (error instanceof NotFoundException || error instanceof ForbiddenException) return undefined;

    throw error;
};

// What a host can do with their club: answer the waiting requests, see who is coming, remove them and close it.
@Injectable()
export class HostedClub {
    constructor(
        private readonly commands: CommandBus,
        private readonly queries: QueryBus,
        private readonly requests: RequestDetailsService,
        private readonly users: TelegramUsers,
    ) {}

    handlers() {
        const composer = new Composer<BotContext>();

        composer.chatType('private').callbackQuery(/^(waiting:(?:first|after|open)|hosted:(?:members|close|closed)|member:(?:open|remove|removed)):([\w-]+)$/, async (ctx) => {
            const [, action, id] = ctx.match;
            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            const { text, buttons, answer } = await this.view(action, id, user.id);

            await changeMessage(ctx, text, { reply_markup: buttons, link_preview_options: { is_disabled: true } });
            await answerPress(ctx, answer);
        });

        return composer;
    }

    // The club with everything its host can do.
    async show(club: ClubListItem, userId: string, botName: string): Promise<View> {
        const { total } = await this.queries.execute(new FindRequestsQuery(club.id, userId, undefined));

        const buttons = new InlineKeyboard()
            .text(texts.waiting(total), `waiting:first:${club.id}`).row()
            .text(texts.coming(club.seatsTaken), `hosted:members:${club.id}`).row();

        if (club.startsAt > new Date()) buttons.add(shareButton(botName, club)).row().text(texts.edit, `edit:menu:${club.id}`).row();

        buttons
            .text(texts.closeClub, `hosted:close:${club.id}`).row()
            .append(toMyClubs());

        return { text: formatClub(club), buttons };
    }

    private async view(action: string, id: string, userId: string): Promise<View> {
        switch (action) {
            case 'waiting:first': return this.list(id, userId);
            case 'waiting:after': return this.listAfter(id, userId);
            case 'waiting:open': return this.openRequest(id, userId);
            case 'hosted:members': return this.members(id, userId);
            case 'member:open': return this.openMember(id, userId);
            case 'member:remove': return this.askToRemove(id, userId);
            case 'member:removed': return this.remove(id, userId);
            case 'hosted:close': return this.askToClose(id, userId);
            default: return this.close(id, userId);
        }
    }

    private async list(clubId: string, userId: string, cursor?: string): Promise<View> {
        const page = await this.queries.execute(new FindRequestsQuery(clubId, userId, cursor)).catch(ignoreNotHosting);

        if (!page) return { text: texts.notHosting, buttons: toMyClubs() };
        if (!page.items.length && cursor) return this.list(clubId, userId); // the rest was answered or withdrawn

        const buttons = new InlineKeyboard();

        for (const { id, user } of page.items) buttons.text(cut(user.name, 40), `waiting:open:${id}`).row();

        if (cursor) buttons.text(texts.firstPage, `waiting:first:${clubId}`);
        // The cursor is too long for a button, so the button names the last request on this page.
        if (page.nextCursor) buttons.text(texts.next, `waiting:after:${page.items.at(-1)!.id}`);

        buttons.row().text(texts.toClub, `mine:open:${clubId}`);

        const lines = page.items.map(({ user, message }) => `${cut(user.name, 50)}: ${cut(message.replace(/\s+/g, ' '), 100) || texts.noMessage}`);

        return { text: page.items.length ? [texts.waiting(page.total), ...lines].join('\n\n') : texts.nobodyWaits, buttons };
    }

    private async listAfter(requestId: string, userId: string) {
        const request = await this.requests.find(requestId, userId);

        if (!request) return { text: texts.requestGone, buttons: toMyClubs() };

        return this.list(request.clubId, userId, encodeCursor(request.appliedAt, request.id));
    }

    private async openRequest(requestId: string, userId: string) {
        const request = await this.requests.find(requestId, userId);

        return request ? formatRequestForHost(request) : { text: texts.requestGone, buttons: toMyClubs() };
    }

    private async members(clubId: string, userId: string): Promise<View> {
        const members = await this.queries.execute(new FindMembersQuery(clubId, userId)).catch(ignoreNotHosting);

        if (!members) return { text: texts.notHosting, buttons: toMyClubs() };

        // Cut shorter than in other places, so that a full club fits into one message.
        const lines = members.map(({ name, city }, i) => `${i + 1}. ${cut(name, 40)}${city && `, ${cut(city, 20)}`}`);

        const names = members.map(({ id, name }, i) => InlineKeyboard.text(`${i + 1}. ${cut(name, 20)}`, `member:open:${id}`));

        return {
            text: members.length ? `${texts.coming(members.length)}\n\n${lines.join('\n')}` : texts.nobodyComes,
            buttons: InlineKeyboard.from([names]).toFlowed(2).row().text(texts.toClub, `mine:open:${clubId}`),
        };
    }

    private async openMember(requestId: string, userId: string): Promise<View> {
        const request = await this.requests.find(requestId, userId);

        if (request?.status === 'approved') return formatMember(request);

        return this.backToMembers(request, userId, texts.notComing);
    }

    private async askToRemove(requestId: string, userId: string): Promise<View> {
        const request = await this.requests.find(requestId, userId);

        if (request?.status !== 'approved') return this.backToMembers(request, userId, texts.notComing);
        if (request.hasStarted) return this.backToMembers(request, userId, texts.clubStarted);

        return {
            text: texts.confirmRemove(cut(request.name, 50), cut(request.clubTitle, 100)),
            buttons: new InlineKeyboard().text(texts.removeYes, `member:removed:${requestId}`).text(texts.cancel, `member:open:${requestId}`),
        };
    }

    private async remove(requestId: string, userId: string): Promise<View> {
        let answer = texts.notComing;

        try {
            await this.commands.execute(new RemoveMemberCommand(requestId, userId));
        } catch (error) {
            if (error instanceof ClubStartedException) answer = texts.clubStarted;
            // Not a member also when this press runs again: the guest is removed already.
            else if (!(error instanceof NotMemberException)) ignoreNotHosting(error);
        }

        return this.backToMembers(await this.requests.find(requestId, userId), userId, answer);
    }

    // No request: the guest has left, or the user is not the host.
    private async backToMembers(request: RequestDetails | undefined, userId: string, answer: string): Promise<View> {
        return request ? { ...await this.members(request.clubId, userId), answer } : { text: texts.requestGone, buttons: toMyClubs() };
    }

    private async askToClose(clubId: string, userId: string) {
        const club = await findClub(this.queries, clubId, userId);

        if (club?.myStatus !== 'host') return { text: texts.notHosting, buttons: toMyClubs() };

        const buttons = new InlineKeyboard().text(texts.closeYes, `hosted:closed:${clubId}`).text(texts.cancel, `mine:open:${clubId}`);

        return { text: texts.confirmClose(cut(club.title, 100), club.startsAt > new Date()), buttons };
    }

    private async close(clubId: string, userId: string) {
        // Not found also when this press runs again: the club is closed already.
        await this.commands.execute(new DeleteClubCommand(clubId, userId)).catch((error: unknown) => {
            if (!(error instanceof NotFoundException)) throw error;
        });

        return { text: texts.notHosting, buttons: toMyClubs() };
    }
}
