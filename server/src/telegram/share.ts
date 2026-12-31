import { InlineKeyboard } from 'grammy';
import type { ClubListItem } from '../clubs/clubs.model.js';
import { cut, formatDate } from './format-club.js';
import { texts } from './texts.js';

const MAX = 60; // letters. The whole address must stay short, and an emoji takes 12 characters in it

// Telegram lets the user choose a chat and sends the text with a link that opens the club in the bot.
export function shareButton(botName: string, club: Pick<ClubListItem, 'id' | 'title' | 'startsAt' | 'place'>) {
    const link = `https://t.me/${botName}?start=club_${club.id}`;
    const text = [cut(club.title, MAX), formatDate(club.startsAt), cut(club.place, MAX)].join('\n');

    return InlineKeyboard.url(texts.share, `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
}

// What /start got from such a link. Anybody can write a link, so the ID may not exist.
export const clubInLink = (start: string) => /^club_([\w-]{1,59})$/.exec(start)?.[1];
