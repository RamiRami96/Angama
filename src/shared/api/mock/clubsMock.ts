import type { Club, ClubFilters, CreateClubInput } from '../types';
import { currentUser, db, newId, toClub } from './db';
import { fail, reply } from './delay';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function matches(club: Club, f: ClubFilters): boolean {
  const q = f.q?.trim().toLowerCase();
  if (f.type && club.type !== f.type) return false;
  if (f.online && club.place !== 'Online') return false;
  if (f.week && new Date(club.startsAt).getTime() - Date.now() > WEEK_MS) return false;
  if (f.freeSeats && club.seatsTaken >= club.seatsTotal) return false;
  if (f.language && club.language !== f.language) return false;
  if (q && !`${club.title} ${club.place} ${club.organizer.name}`.toLowerCase().includes(q)) return false;
  return true;
}

export function getClubs(filters: ClubFilters): Promise<Club[]> {
  if (filters.q?.trim().toLowerCase() === 'error') return fail(500, 'Mock server error');
  const user = currentUser();
  const list = db.clubs
    .map((c) => toClub(c, user))
    .filter((c) => matches(c, filters))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return reply(list);
}

export function getClub(id: string): Promise<Club> {
  const club = db.clubs.find((c) => c.id === id);
  return club ? reply(toClub(club, currentUser())) : fail(404, 'Club not found');
}

export function createClub(input: CreateClubInput): Promise<Club> {
  const user = currentUser();
  if (!user) return fail(401, 'Not logged in');
  if (user.hostedClubId) return fail(409, 'You already host a club');
  const club = {
    ...input,
    id: newId('c'),
    level: 'All levels',
    seatsTaken: 0,
    organizer: { id: user.id, name: user.name },
  };
  db.clubs.push(club);
  user.role = 'organizer';
  user.hostedClubId = club.id;
  return reply(toClub(club, user));
}

export function cancelClub(id: string): Promise<void> {
  const user = currentUser();
  if (!user) return fail(401, 'Not logged in');
  db.clubs = db.clubs.filter((c) => c.id !== id);
  if (user.hostedClubId === id) user.hostedClubId = null;
  return reply(undefined);
}
