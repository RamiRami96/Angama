import type { CLUB_TYPES } from '../club-rules.js';

// The bot checks the limits in club-rules.ts while it asks the questions.
export type CreateClubDto = {
    title: string;
    description: string;
    type: (typeof CLUB_TYPES)[number];
    startsAt: string; // ISO 8601, in the future
    durationMin: number;
    seatsTotal: number;
    language: string;
    place: string;
    interests: string[]; // names that do not exist are ignored
};
