import { getToken } from '../token';
import type { Application, Club, JoinRequest, Page, User } from '../types';
import { demoPassword, demoUser, organizerUser, seedClubs, seedRelations, seedRequestsFor, type DbClub } from './seed';

type Relation = 'pending' | 'approved' | 'declined';
type Account = { user: User; password: string };

export const PAGE_SIZE = 5;

export const db = {
  accounts: {
    [demoUser.email]: { user: { ...demoUser }, password: demoPassword },
    [organizerUser.email]: { user: { ...organizerUser }, password: demoPassword },
  } as Record<string, Account>,
  clubs: seedClubs.map((c) => ({ ...c })) as DbClub[],
  relations: {
    [demoUser.id]: { ...seedRelations },
    [organizerUser.id]: { c2: 'approved', c3: 'approved' },
  } as Record<string, Record<string, Relation>>,
  messages: {} as Record<string, string>,
  requests: {} as Record<string, JoinRequest[]>,
  nextId: 1,
};

export function newId(prefix: string) {
  return `${prefix}${db.nextId++}`;
}

export function makeToken(user: User) {
  return `mock-${user.id}`;
}

export function currentUser(): User | null {
  const token = getToken();
  const account = Object.values(db.accounts).find((a) => makeToken(a.user) === token);
  return account?.user ?? null;
}

export function toClub(club: DbClub, user: User | null): Club {
  const isHost = !!user && club.organizer.id === user.id;
  const relation = user ? db.relations[user.id]?.[club.id] : undefined;
  return { ...club, myStatus: isHost ? 'host' : (relation ?? 'none') };
}

export function applicationsOf(user: User): Application[] {
  const relations = db.relations[user.id] ?? {};
  return db.clubs
    .filter((c) => relations[c.id])
    .map((c) => ({
      id: `app-${c.id}`,
      status: relations[c.id],
      message: db.messages[`${user.id}:${c.id}`] ?? '',
      club: toClub(c, user),
    }));
}

export function pageOf<T>(all: T[], page: number): Page<T> {
  const start = (page - 1) * PAGE_SIZE;
  const items = all.slice(start, start + PAGE_SIZE);
  return { items, nextPage: start + PAGE_SIZE < all.length ? page + 1 : null, total: all.length };
}

export function requestsOf(clubId: string): JoinRequest[] {
  if (!db.requests[clubId]) db.requests[clubId] = seedRequestsFor(clubId);
  return db.requests[clubId];
}
