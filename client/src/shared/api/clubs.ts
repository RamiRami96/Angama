import { api } from './client';
import { buildQuery } from './query';
import type { Club, ClubFilters, CreateClubInput, CursorPage } from './types';

export function getClubs(filters: ClubFilters, cursor?: string): Promise<CursorPage<Club>> {
  const { q, ...rest } = filters;
  return api.get(`/clubs${buildQuery({ ...rest, search: q, cursor })}`);
}

export const getClub = (id: string): Promise<Club> => api.get(`/clubs/${id}`);

export function createClub(input: CreateClubInput): Promise<Club> {
  return api.post('/clubs', input);
}

export function cancelClub(id: string): Promise<void> {
  return api.del(`/clubs/${id}`);
}

export function applyToClub(clubId: string, message: string): Promise<void> {
  return api.post(`/clubs/${clubId}/applications`, { message });
}

export function leaveClub(clubId: string): Promise<void> {
  return api.del(`/clubs/${clubId}/participation`);
}

export function withdrawApplication(applicationId: string): Promise<void> {
  return api.del(`/applications/${applicationId}`);
}
