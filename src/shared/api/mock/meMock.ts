import type { Application, Club, Page, UpdateProfileInput, User } from '../types';
import { applicationsOf, currentUser, db, pageOf, toClub } from './db';
import { fail, reply } from './delay';

export function getMe(): Promise<User> {
  const user = currentUser();
  return user ? reply({ ...user }) : fail(401, 'Not logged in');
}

export function updateProfile(input: UpdateProfileInput): Promise<User> {
  const user = currentUser();
  if (!user) return fail(401, 'Not logged in');
  Object.assign(user, input);
  return reply({ ...user });
}

export function uploadAvatar(uri: string): Promise<User> {
  const user = currentUser();
  if (!user) return fail(401, 'Not logged in');
  user.avatarUrl = uri;
  return reply({ ...user });
}

export function getMyApplications(): Promise<Application[]> {
  const user = currentUser();
  return user ? reply(applicationsOf(user)) : fail(401, 'Not logged in');
}

export function getGoingClubs(page: number): Promise<Page<Club>> {
  const user = currentUser();
  if (!user) return fail(401, 'Not logged in');
  const going = db.clubs
    .map((c) => toClub(c, user))
    .filter((c) => c.myStatus === 'approved')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return reply(pageOf(going, page));
}
