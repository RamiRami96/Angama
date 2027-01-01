import { InlineKeyboard } from 'grammy';
import type { ClubListItem } from '../clubs/clubs.model.js';
import { cut, formatDate } from './format-club.js';
import { texts } from './texts.js';

const MAX = 60;

export function shareButton(botName: string, club: Pick<ClubListItem, 'id' | 'title' | 'startsAt' | 'place'>) {
    const link = `https://t.me/${botName}?start=club_${club.id}`;
    const text = [cut(club.title, MAX), formatDate(club.startsAt), cut(club.place, MAX)].join('\n');

    return InlineKeyboard.url(texts.share, `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`);
}

export const clubInLink = (start: string) => /^club_([\w-]{1,59})$/.exec(start)?.[1];
