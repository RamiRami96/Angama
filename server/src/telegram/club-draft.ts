import { length } from 'class-validator';
import {
    CLUB_TYPES, DESCRIPTION_MAX, DESCRIPTION_MIN, DURATIONS, LANGUAGES, PLACE_MIN, SEATS_MAX, SEATS_MIN, TITLE_MAX, TITLE_MIN,
} from '../clubs/club-rules.js';
import { botTimeZone, parseWhen, toDate, today } from './parse-date.js';
import type { Interest } from './telegram.users.js';
import { texts } from './texts.js';

export type FullDraft = {
    title: string;
    type: (typeof CLUB_TYPES)[number];
    description: string;
    interestIds: number[];
    day: string;
    startsAt: string;
    durationMin: number;
    language: string;
    place: string;
    seatsTotal: number;
};

export type ClubDraft = Partial<FullDraft>;
export type Question = keyof FullDraft;

// In the order they are asked. The day and the time are two halves of one step.
const STEPS: Question[][] = [['title'], ['type'], ['description'], ['interestIds'], ['day', 'startsAt'], ['durationMin'], ['language'], ['place'], ['seatsTotal']];

const PLACE_MAX = 100; // the bot shows no more than this

export const nextQuestion = (draft: ClubDraft) => STEPS.flat().find((question) => draft[question] === undefined);

export const isFull = (draft: ClubDraft): draft is FullDraft => !nextQuestion(draft);

export const stepOf = (question: Question) =>
    texts.step(STEPS.findIndex((questions) => questions.includes(question)) + 1, STEPS.length);

// How far the user is with the questions that take more than one press.
export type Progress = { day?: string; interestIds?: number[] };

type Answer = { answer: ClubDraft } | { problem: string };

// "on:3" and "off:3" change the choice, "done" ends it.
export function readInterests(text: string, chosen: number[], interests: Interest[]): Answer | { chosen: number[] } {
    if (text === 'done') return chosen.length ? { answer: { interestIds: chosen } } : { problem: texts.chooseInterest };

    const [, action, digits] = /^(on|off):(\d{1,9})$/.exec(text) ?? [];
    const id = Number(digits);

    if (!interests.some((interest) => interest.id === id)) return { problem: texts.hostProblems.interestIds };

    const others = chosen.filter((one) => one !== id);

    return { chosen: action === 'on' ? [...others, id] : others };
}

// Typed answers and buttons come here, because the data of a button can be changed too.
export function readAnswer(question: Exclude<Question, 'interestIds'>, text: string, draft: ClubDraft, now = new Date()): Answer {
    if (question === 'day' || question === 'startsAt') return readWhen(question, text, draft, now);

    const answer = read(question, text);

    return answer ? { answer } : { problem: texts.hostProblems[question] };
}

function read(question: Exclude<Question, 'day' | 'startsAt' | 'interestIds'>, text: string): ClubDraft | undefined {
    const line = text.replace(/\s+/g, ' ');

    switch (question) {
        case 'title':
            return length(line, TITLE_MIN, TITLE_MAX) ? { title: line } : undefined;
        case 'type': {
            const type = CLUB_TYPES.find((one) => one === text);
            return type && { type };
        }
        case 'description':
            return length(text, DESCRIPTION_MIN, DESCRIPTION_MAX) ? { description: text } : undefined;
        case 'durationMin': {
            const durationMin = DURATIONS.find((one) => String(one) === text);
            return durationMin && { durationMin };
        }
        case 'language': {
            const language = LANGUAGES.find((one) => one === text);
            return language && { language };
        }
        case 'place':
            if (/^online$/i.test(line)) return { place: 'Online' }; // the filter looks for exactly this word
            return length(line, PLACE_MIN, PLACE_MAX) ? { place: line } : undefined;
        case 'seatsTotal': {
            const seatsTotal = /^\d{1,2}$/.test(text) ? Number(text) : 0;
            return seatsTotal >= SEATS_MIN && seatsTotal <= SEATS_MAX ? { seatsTotal } : undefined;
        }
    }
}

function readWhen(question: 'day' | 'startsAt', text: string, draft: ClubDraft, now: Date): Answer {
    const when = parseWhen(text);
    const day = when?.day ?? (question === 'startsAt' ? draft.day : undefined);

    if (!when || !day) return { problem: texts.hostProblems[question] };
    if (day < today(botTimeZone(), now)) return { problem: texts.dateInPast };
    if (!when.time) return { answer: { day } };

    const startsAt = toDate(day, when.time, botTimeZone());

    if (!startsAt) return { problem: texts.hostProblems[question] };
    if (startsAt <= now) return { problem: texts.dateInPast };

    return { answer: { day, startsAt: startsAt.toISOString() } };
}
