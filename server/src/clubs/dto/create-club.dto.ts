import type { CLUB_TYPES } from '../club-rules.js';

export type CreateClubDto = {
    title: string;
    description: string;
    type: (typeof CLUB_TYPES)[number];
    startsAt: string;
    durationMin: number;
    seatsTotal: number;
    language: string;
    place: string;
    interestIds: number[];
};
