import { Injectable, NotFoundException } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { Composer, InlineKeyboard } from 'grammy';
import type { InlineKeyboardButton } from 'grammy/types';
import { CacheService } from '../cache/cache.service.js';
import type { ClubFiltersDto } from '../clubs/dto/club-filters.dto.js';
import { FindClubQuery } from '../clubs/queries/find-club.query.js';
import { FindClubsQuery } from '../clubs/queries/find-clubs.query.js';
import { Apply } from './apply.js';
import { answerPress, botNameOf, changeMessage, type BotContext } from './context.js';
import { formatClub } from './format-club.js';
import { shareButton } from './share.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

const FILTERS = new Map<string, { label: string; filters: ClubFiltersDto }>([
    ['all', { label: 'All upcoming', filters: {} }],
    ['week', { label: 'This week', filters: { week: 'true' } }],
    ['online', { label: 'Online', filters: { online: 'true' } }],
    ['english', { label: 'English', filters: { language: 'English' } }],
    ['seats', { label: 'Free seats', filters: { freeSeats: 'true' } }],
    ['speaking', { label: 'Speaking clubs', filters: { type: 'speaking' } }],
    ['game', { label: 'Games', filters: { type: 'game' } }],
]);

const SEARCH_SECONDS = 24 * 60 * 60;

// What the user has found so far. The search only goes forward, so this is how Back finds its way.
type Search = { filter: string; clubIds: string[]; nextCursor: string | null };

const searchKey = (chatId: number) => `telegram:search:${chatId}`;

const filterButtons = () => InlineKeyboard
    .from([[...FILTERS].map(([key, { label }]) => InlineKeyboard.text(label, `find:${key}`))])
    .toFlowed(2);

@Injectable()
export class FindClubs {
    constructor(
        private readonly queries: QueryBus,
        private readonly cache: CacheService,
        private readonly users: TelegramUsers,
        private readonly apply: Apply,
    ) {}

    handlers() {
        const composer = new Composer<BotContext>();
        const chat = composer.chatType('private');

        chat.hears(texts.find, async (ctx) => {
            if (!await this.users.find(ctx.from.id)) return ctx.reply(texts.startFirst);

            await ctx.reply(texts.chooseFilter, { reply_markup: filterButtons() });
            ctx.session = undefined; // the user has left an unfinished request
        });

        chat.callbackQuery('find:menu', async (ctx) => {
            await changeMessage(ctx, texts.chooseFilter, { reply_markup: filterButtons() });
            await answerPress(ctx);
        });

        chat.callbackQuery(/^find:(\w+)$/, async (ctx, next) => {
            const filter = ctx.match[1];

            if (!FILTERS.has(filter)) return next();

            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            const search = await this.more({ filter, clubIds: [], nextCursor: null }, user.id);

            if (search.clubIds.length) {
                await this.cache.save(searchKey(ctx.chatId), search, SEARCH_SECONDS);
                await this.show(ctx, search, 0, user.id);
            } else {
                await changeMessage(ctx, texts.noClubs, { reply_markup: new InlineKeyboard().text(texts.changeFilter, 'find:menu') });
            }

            await answerPress(ctx);
        });

        // The button names the club it belongs to, so pressing it twice opens the same club twice.
        chat.callbackQuery(/^club:(back|next):([\w-]+)$/, async (ctx, next) => {
            const user = await this.users.find(ctx.from.id);
            let search = await this.cache.read<Search>(searchKey(ctx.chatId));
            const current = search?.clubIds.indexOf(ctx.match[2]) ?? -1;
            const wanted = current + (ctx.match[1] === 'next' ? 1 : -1);

            if (!user || !search || current < 0 || wanted < 0) return next();

            if (wanted === search.clubIds.length && search.nextCursor) {
                search = await this.more(search, user.id);
                await this.cache.save(searchKey(ctx.chatId), search, SEARCH_SECONDS);
            }

            const found = wanted < search.clubIds.length;

            await this.show(ctx, search, found ? wanted : current, user.id);
            await answerPress(ctx, found ? undefined : texts.lastClub);
        });

        return composer;
    }

    private async more({ filter, clubIds, nextCursor }: Search, userId: string): Promise<Search> {
        const filters = Object.assign({}, FILTERS.get(filter)?.filters, nextCursor && { cursor: nextCursor });
        const page = await this.queries.execute(new FindClubsQuery(filters, userId));

        return { filter, clubIds: [...clubIds, ...page.items.map(({ id }) => id)], nextCursor: page.nextCursor };
    }

    private async show(ctx: BotContext, { clubIds, nextCursor }: Search, position: number, userId: string) {
        const id = clubIds[position];
        const { text, row } = await this.describe(id, userId, botNameOf(ctx));
        const buttons = new InlineKeyboard();

        if (row) buttons.add(...row).row();
        if (position > 0) buttons.text(texts.back, `club:back:${id}`);
        if (position < clubIds.length - 1 || nextCursor) buttons.text(texts.next, `club:next:${id}`);

        buttons.row().text(texts.changeFilter, 'find:menu');

        await changeMessage(ctx, text, { reply_markup: buttons, link_preview_options: { is_disabled: true } });
    }

    // Read again, not from the search: the club may have changed since then.
    private async describe(id: string, userId: string, botName: string): Promise<{ text: string; row?: InlineKeyboardButton[] }> {
        try {
            const club = await this.queries.execute(new FindClubQuery(id, userId));

            if (club.startsAt <= new Date()) return { text: texts.clubStarted };

            const button = await this.apply.buttonFor(club, userId);

            return { text: formatClub(club), row: [...(button ? [button] : []), shareButton(botName, club)] };
        } catch (error) {
            if (error instanceof NotFoundException) return { text: texts.clubDeleted };

            throw error;
        }
    }
}
