import { currentUser, db } from './db';
import { fail, reply } from './delay';

export function applyToClub(clubId: string, message: string): Promise<void> {
  const user = currentUser();
  const club = db.clubs.find((c) => c.id === clubId);
  if (!user) return fail(401, 'Not logged in');
  if (!club) return fail(404, 'Club not found');
  if (club.seatsTaken >= club.seatsTotal) return fail(409, 'This club is full');
  db.relations[user.id] = { ...db.relations[user.id], [clubId]: 'pending' };
  db.messages[`${user.id}:${clubId}`] = message;
  return reply(undefined);
}

export function withdrawApplication(applicationId: string): Promise<void> {
  const user = currentUser();
  if (!user) return fail(401, 'Not logged in');
  delete db.relations[user.id]?.[applicationId.replace('app-', '')];
  return reply(undefined);
}

export function leaveClub(clubId: string): Promise<void> {
  const user = currentUser();
  const club = db.clubs.find((c) => c.id === clubId);
  if (!user || !club) return fail(404, 'Club not found');
  delete db.relations[user.id]?.[clubId];
  club.seatsTaken = Math.max(0, club.seatsTaken - 1);
  return reply(undefined);
}
