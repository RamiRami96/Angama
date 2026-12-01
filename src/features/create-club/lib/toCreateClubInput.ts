import type { CreateClubInput } from '@/shared/api';
import type { CreateClubValues } from '../model/schema';
import { buildStartsAt } from './clubDate';

export function toCreateClubInput(values: CreateClubValues): CreateClubInput {
  return {
    title: values.title.trim(),
    type: values.type,
    description: values.description.trim(),
    startsAt: buildStartsAt(values.date, values.startTime) ?? '',
    durationMin: values.durationMin,
    seatsTotal: values.seats,
    language: values.language,
    place: values.place.trim(),
    interests: values.interests,
  };
}

export function stepSeats(value: number, delta: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value + delta));
}
