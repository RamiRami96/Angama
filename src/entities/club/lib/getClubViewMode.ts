import type { Club, User } from '@/shared/api';

export type ClubViewMode = 'guest' | 'going' | 'host';

export function getClubViewMode(club: Club, user?: Pick<User, 'id'>): ClubViewMode {
  if (club.myStatus === 'host' || (user !== undefined && club.organizer.id === user.id)) return 'host';
  if (club.myStatus === 'approved') return 'going';
  return 'guest';
}
