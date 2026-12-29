import type { ClubListItem } from '../clubs/clubs.model.js';
import { texts } from './texts.js';

// The server accepts texts of any length, and Telegram takes 4096 characters in one message.
export function cut(text: string, max: number) {
    const letters = Array.from(text); // not text.slice(): it could cut an emoji in half

    return letters.length > max ? `${letters.slice(0, max).join('')}…` : text;
}

// Telegram does not tell us the zone of the user, so all dates use one zone and name it.
export function formatDate(date: Date) {
    const timeZone = process.env.TELEGRAM_TIME_ZONE || 'Asia/Almaty';
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((one) => one.type === type)?.value;

    const year = part('year') === String(new Date().getFullYear()) ? '' : ` ${part('year')}`;
    const zone = timeZone.split('/').at(-1)!.replaceAll('_', ' ');

    return `${part('weekday')} ${part('day')} ${part('month')}${year}, ${part('hour')}:${part('minute')} (${zone} time)`;
}

export function formatClub(club: ClubListItem) {
    return [
        cut(club.title, 100),
        '',
        `${texts.clubType[club.type]} · ${cut(club.language, 50)}`,
        `${formatDate(club.startsAt)} · ${club.durationMin} min`,
        `Place: ${cut(club.place, 100)}`,
        `Organizer: ${cut(club.organizer.name, 50)}`,
        texts.freeSeats(club.seatsTotal - club.seatsTaken, club.seatsTotal),
        ...(club.myStatus === 'none' ? [] : ['', texts.myStatus[club.myStatus as keyof typeof texts.myStatus]]),
        '',
        cut(club.description, 500),
    ].join('\n');
}
