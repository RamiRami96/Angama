import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Composer, InlineKeyboard } from 'grammy';
import { FindRequestsQuery } from '../applications/queries/find-requests.query.js';
import { RequestDetailsService } from '../applications/request-details.js';
import type { ClubListItem } from '../clubs/clubs.model.js';
import { DeleteClubCommand } from '../clubs/commands/delete-club.command.js';
import { encodeCursor } from '../common/cursor.js';
import { answerPress, changeMessage, type BotContext } from './context.js';
import { findClub } from './find-club.js';
import { cut, formatClub } from './format-club.js';
import { formatRequestForHost } from './format-request.js';
import { shareButton } from './share.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

type View = { text: string; buttons: InlineKeyboard };

const toMyClubs = () => new InlineKeyboard().text(texts.toMyClubs, 'mine:page:0');

// What a host can do with their club: answer the waiting requests and close it.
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

        composer.chatType('private').callbackQuery(/^(waiting:(?:first|after|open)|hosted:(?:close|closed)):([\w-]+)$/, async (ctx) => {
            const [, action, id] = ctx.match;
            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            const { text, buttons } = await this.view(action, id, user.id);

            await changeMessage(ctx, text, { reply_markup: buttons, link_preview_options: { is_disabled: true } });
            await answerPress(ctx);
        });

        return composer;
    }

    // The club with everything its host can do.
    async show(club: ClubListItem, userId: string, botName: string): Promise<View> {
        const { total } = await this.queries.execute(new FindRequestsQuery(club.id, userId, undefined));

        const buttons = new InlineKeyboard().text(texts.waiting(total), `waiting:first:${club.id}`).row();

        if (club.startsAt > new Date()) buttons.add(shareButton(botName, club)).row();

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
            case 'hosted:close': return this.askToClose(id, userId);
            default: return this.close(id, userId);
        }
    }

    private async list(clubId: string, userId: string, cursor?: string): Promise<View> {
        const page = await this.queries.execute(new FindRequestsQuery(clubId, userId, cursor)).catch((error: unknown) => {
            if (error instanceof NotFoundException || error instanceof ForbiddenException) return undefined;

            throw error;
        });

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
