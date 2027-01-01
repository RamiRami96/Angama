import { Injectable, NotFoundException } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { length } from 'class-validator';
import { Composer, InlineKeyboard } from 'grammy';
import type { InlineKeyboardButton } from 'grammy/types';
import { CacheService } from '../cache/cache.service.js';
import { SEARCH_MAX, SEARCH_MIN } from '../clubs/club-rules.js';
import type { ClubFiltersDto } from '../clubs/dto/club-filters.dto.js';
import { FindClubQuery } from '../clubs/queries/find-club.query.js';
import { FindClubsQuery } from '../clubs/queries/find-clubs.query.js';
import { Apply } from './apply.js';
import { readInterests } from './club-draft.js';
import { answerPress, botNameOf, cleanLine, showMessage, type BotContext } from './context.js';
import { formatClub } from './format-club.js';
import { interestButtons } from './keyboards/interest-buttons.js';
import { isMenuButton } from './menu.js';
import { shareButton } from './share.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

type Filter = keyof typeof texts.filters;

const FILTERS: Record<Filter, ClubFiltersDto> = {
    week: { week: 'true' },
    online: { online: 'true' },
    english: { language: 'English' },
    seats: { freeSeats: 'true' },
    speaking: { type: 'speaking' },
    game: { type: 'game' },
};

const isFilter = (key: string): key is Filter => Object.hasOwn(FILTERS, key);
const allFilters = Object.keys(FILTERS).filter(isFilter);

const SEARCH_SECONDS = 24 * 60 * 60; // the privacy text names it

type Choice = { chosen: Filter[]; interestIds?: number[]; text?: string };

// The filter menu. Only the newest one of a chat works: an older one would show filters that are not chosen any more.
type Menu = Choice & { id: number };

// What the user has found so far. The search only goes forward, so this is how Back finds its way.
type Search = Choice & { clubIds: string[]; nextCursor: string | null };

const menuKey = (chatId: number) => `telegram:filters:${chatId}`;
const searchKey = (chatId: number) => `telegram:search:${chatId}`;

// A club has one type, so "Games" replaces "Speaking clubs". The order stays the same, for the cache of the clubs.
function change(chosen: Filter[], filter: Filter, on: boolean) {
    const [field] = Object.keys(FILTERS[filter]);

    return allFilters.filter((other) => other === filter ? on : chosen.includes(other) && !(on && Object.hasOwn(FILTERS[other], field)));
}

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

            await this.menu(ctx, { id: ctx.update.update_id, chosen: [] });
            ctx.session = undefined; // the user has left an unfinished request
        });

        // Under a club: the filters that found it.
        chat.callbackQuery('find:menu', async (ctx) => {
            if (!await this.users.find(ctx.from.id)) return answerPress(ctx, texts.startFirst);

            const search = await this.cache.read<Search>(searchKey(ctx.chatId));

            await this.menu(ctx, { id: ctx.update.update_id, chosen: search?.chosen ?? [], interestIds: search?.interestIds, text: search?.text });
            await answerPress(ctx);
        });

        // "on" and "off" and not "switch": pressing twice does the same as pressing once.
        chat.callbackQuery(/^find:(on|off):(\d+):(\w+)$/, async (ctx, next) => {
            const [, action, id, filter] = ctx.match;
            const menu = await this.cache.read<Menu>(menuKey(ctx.chatId));

            if (menu?.id !== Number(id) || !isFilter(filter)) return next();

            await this.menu(ctx, { ...menu, chosen: change(menu.chosen, filter, action === 'on') });
            await answerPress(ctx);
        });

        chat.callbackQuery(/^find:interest:(\d+):(.+)$/, async (ctx, next) => {
            const [, id, action] = ctx.match;
            const menu = await this.cache.read<Menu>(menuKey(ctx.chatId));

            if (menu?.id !== Number(id)) return next();

            if (action === 'done') {
                await this.menu(ctx, menu);
            } else {
                const result = readInterests(action, menu.interestIds ?? [], await this.users.interests());

                if (!('chosen' in result)) return next();

                const changed = { ...menu, interestIds: result.chosen.sort((a, b) => a - b) }; // one order, for the cache of the clubs

                await this.cache.save(menuKey(ctx.chatId), changed, SEARCH_SECONDS);
                await this.askInterests(ctx, changed);
            }

            await answerPress(ctx);
        });

        chat.callbackQuery(/^find:(interests|text|clear|back|show):(\d+)$/, async (ctx, next) => {
            const user = await this.users.find(ctx.from.id);
            const menu = await this.cache.read<Menu>(menuKey(ctx.chatId));

            if (!user || menu?.id !== Number(ctx.match[2])) return next();

            switch (ctx.match[1]) {
                case 'interests': await this.askInterests(ctx, menu); break;
                case 'text': await this.askText(ctx, menu); break;
                case 'clear': await this.menu(ctx, { ...menu, text: undefined }); break;
                case 'back': await this.menu(ctx, menu); break;
                case 'show': await this.find(ctx, menu, user.id);
            }

            await answerPress(ctx);
        });

        chat.on('message', async (ctx, next) => {
            const { text } = ctx.message;

            if (ctx.session?.step !== 'search' || text?.startsWith('/') || isMenuButton(text)) return next();

            const user = await this.users.find(ctx.from.id);
            const menu = await this.cache.read<Menu>(menuKey(ctx.chatId));

            if (!user || !menu) return next();
            if (!text) return this.askText(ctx, menu, texts.onlyText);

            const wanted = cleanLine(text);

            if (!length(wanted, SEARCH_MIN, SEARCH_MAX)) return this.askText(ctx, menu, texts.badSearch);

            await this.find(ctx, { ...menu, text: wanted }, user.id);
            ctx.session = undefined;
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

    private async menu(ctx: BotContext, menu: Menu) {
        const { id, chosen, interestIds, text } = menu;
        const filters = allFilters.map((filter) => chosen.includes(filter)
            ? InlineKeyboard.text(`✅ ${texts.filters[filter]}`, `find:off:${id}:${filter}`)
            : InlineKeyboard.text(texts.filters[filter], `find:on:${id}:${filter}`));
        const buttons = InlineKeyboard.from([filters]).toFlowed(2).row()
            .text(texts.filterInterests, `find:interests:${id}`).row()
            .text(texts.searchText, `find:text:${id}`);

        if (text) buttons.text(texts.clearText, `find:clear:${id}`);

        buttons.row().text(texts.showClubs, `find:show:${id}`);

        const more = [
            ...(interestIds?.length ? [texts.chosenInterests(await this.namesOf(interestIds))] : []),
            ...(text ? [texts.searchedText(text)] : []),
        ];

        await this.cache.save(menuKey(ctx.chatId!), menu, SEARCH_SECONDS);
        await showMessage(ctx, more.length ? `${texts.chooseFilter}\n\n${more.join('\n')}` : texts.chooseFilter, buttons);

        if (ctx.session?.step === 'search') ctx.session = undefined;
    }

    private async namesOf(interestIds: number[]) {
        return (await this.users.interests()).filter(({ id }) => interestIds.includes(id)).map(({ name }) => name);
    }

    private async askInterests(ctx: BotContext, { id, interestIds = [] }: Menu) {
        await showMessage(ctx, texts.askFilterInterests, interestButtons(await this.users.interests(), interestIds, `find:interest:${id}`));
    }

    private async askText(ctx: BotContext, { id }: Menu, problem?: string) {
        await showMessage(ctx, problem ? `${problem}\n\n${texts.askSearch}` : texts.askSearch, new InlineKeyboard().text(texts.cancel, `find:back:${id}`));
        ctx.session = { step: 'search' };
    }

    private async find(ctx: BotContext, { chosen, interestIds, text }: Choice, userId: string) {
        const search = await this.more({ chosen, interestIds, text, clubIds: [], nextCursor: null }, userId);

        await this.cache.save(searchKey(ctx.chatId!), search, SEARCH_SECONDS); // also with no clubs, for "Change filter"

        if (search.clubIds.length) return this.show(ctx, search, 0, userId);

        const names = [
            ...chosen.map((filter) => texts.filters[filter]),
            ...(interestIds?.length ? [texts.aboutInterests(await this.namesOf(interestIds))] : []),
            ...(text ? [`“${text}”`] : []),
        ];

        await showMessage(ctx, texts.noClubs(names), new InlineKeyboard().text(texts.changeFilter, 'find:menu'));
    }

    private async more(search: Search, userId: string): Promise<Search> {
        const filters: ClubFiltersDto = Object.assign({}, ...search.chosen.map((filter) => FILTERS[filter]));

        if (search.interestIds?.length) filters.interestIds = search.interestIds;
        if (search.text) filters.search = search.text;
        if (search.nextCursor) filters.cursor = search.nextCursor;

        const page = await this.queries.execute(new FindClubsQuery(filters, userId));

        return { ...search, clubIds: [...search.clubIds, ...page.items.map(({ id }) => id)], nextCursor: page.nextCursor };
    }

    private async show(ctx: BotContext, { clubIds, nextCursor }: Search, position: number, userId: string) {
        const id = clubIds[position];
        const { text, row } = await this.describe(id, userId, botNameOf(ctx));
        const buttons = new InlineKeyboard();

        if (row) buttons.add(...row).row();
        if (position > 0) buttons.text(texts.back, `club:back:${id}`);
        if (position < clubIds.length - 1 || nextCursor) buttons.text(texts.next, `club:next:${id}`);

        buttons.row().text(texts.changeFilter, 'find:menu');

        await showMessage(ctx, text, buttons);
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
