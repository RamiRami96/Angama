import { z } from 'zod';
import { interestsField } from '@/shared/lib';
import { buildStartsAt, isTodayOrLater, isValidTime, parseClubDate } from '../lib/clubDate';

export const DURATIONS = [60, 90, 120] as const;
export const LANGUAGES = ['English', 'Russian', 'Kazakh'] as const;
export const SEATS_MIN = 2;
export const SEATS_MAX = 30;

export const createClubSchema = z
  .object({
    title: z.string().trim().min(3, 'Name is too short').max(60),
    type: z.enum(['speaking', 'game']),
    description: z.string().trim().min(10, 'Tell people what to expect').max(500),
    date: z
      .string()
      .min(1, 'Pick a date')
      .refine((v) => parseClubDate(v) !== null, 'Use a date like 26 Nov 2026')
      .refine((v) => isTodayOrLater(v), 'Pick a date in the future'),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM').refine(isValidTime, 'Use a time like 19:00'),
    durationMin: z.union([z.literal(60), z.literal(90), z.literal(120)]),
    seats: z.number().int().min(SEATS_MIN).max(SEATS_MAX),
    language: z.enum(LANGUAGES),
    place: z.string().trim().min(2, 'Enter a place or Online'),
    interests: interestsField,
  })
  .superRefine((values, ctx) => {
    const startsAt = buildStartsAt(values.date, values.startTime);
    if (startsAt && new Date(startsAt).getTime() <= Date.now()) {
      ctx.addIssue({ code: 'custom', path: ['startTime'], message: 'Pick a time in the future' });
    }
  });

export type CreateClubValues = z.infer<typeof createClubSchema>;

export const createClubDefaults: CreateClubValues = {
  title: '',
  type: 'speaking',
  description: '',
  date: '',
  startTime: '',
  durationMin: 90,
  seats: SEATS_MIN + 8,
  language: 'English',
  place: '',
  interests: [],
};
