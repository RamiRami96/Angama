import type { Club } from '@/shared/api';

export function getSeatsLeft(club: Pick<Club, 'seatsTotal' | 'seatsTaken'>): number {
  return Math.max(0, club.seatsTotal - club.seatsTaken);
}

export function getSeatsText(club: Pick<Club, 'seatsTotal' | 'seatsTaken'>): string {
  const left = getSeatsLeft(club);
  if (left === 0) return 'Full';
  if (left === 1) return 'Last seat';
  return `${left} seats left`;
}

export function getSeatsPercent(club: Pick<Club, 'seatsTotal' | 'seatsTaken'>): number {
  if (club.seatsTotal <= 0) return 0;
  return Math.min(100, Math.round((club.seatsTaken / club.seatsTotal) * 100));
}
