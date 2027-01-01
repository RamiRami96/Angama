import { InlineKeyboard } from 'grammy';
import { CLUB_TYPES, DURATIONS, LANGUAGES } from '../../clubs/club-rules.js';
import type { ClubDraft, Question } from '../club-draft.js';
import { botTimeZone, toDate, today } from '../parse-date.js';
import { texts } from '../texts.js';

const DAY = 24 * 60 * 60 * 1000;
const TIMES = ['10:00', '12:00', '15:00', '18:00', '19:00', '20:00'];
const SEATS = ['6', '10', '15', '20'];

const same = (values: string[]) => values.map((value) => [value, value]);

function nextDays(now: Date) {
    const first = Date.parse(today(botTimeZone(), now));

    return Array.from({ length: 7 }, (_, i) => {
        const date = new Date(first + i * DAY);
        const [weekday, day, month] = date.toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '').split(' ');

        return [`${weekday} ${day} ${month}`, date.toISOString().slice(0, 10)];
    });
}

// Label and value of the common answers. The other questions are answered in words.
function commonAnswers(question: Question, draft: ClubDraft, now: Date): string[][] {
    switch (question) {
        case 'type': return CLUB_TYPES.map((type) => [texts.clubType[type], type]);
        case 'day': return nextDays(now);
        case 'startsAt': return same(TIMES.filter((time) => (toDate(draft.day!, time, botTimeZone()) ?? now) > now));
        case 'durationMin': return DURATIONS.map((minutes) => [`${minutes} min`, String(minutes)]);
        case 'language': return same([...LANGUAGES]);
        case 'place': return same(['Online']);
        case 'seatsTotal': return same(SEATS);
        default: return [];
    }
}

// The prefix says who reads the answer: 'host' makes a new club, 'set' changes one.
export function hostButtons(question: Question, draft: ClubDraft, now = new Date(), prefix: 'host' | 'set' = 'host') {
    const buttons = commonAnswers(question, draft, now).map(([label, value]) => InlineKeyboard.text(label, `${prefix}:${question}:${value}`));

    return buttons.length ? InlineKeyboard.from([buttons]).toFlowed(question === 'seatsTotal' ? 4 : 3) : undefined;
}

// The ID ties the buttons to the club above them, so an old summary cannot publish a newer one.
export const summaryButtons = (id: number) => new InlineKeyboard()
    .text(texts.publish, `host:publish:${id}`).row()
    .text(texts.startOver, `host:again:${id}`).text(texts.cancel, `host:cancel:${id}`);
