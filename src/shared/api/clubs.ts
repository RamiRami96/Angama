import { USE_MOCKS } from '@/shared/config';
import { api } from './client';
import * as mock from './mock/clubsMock';
import * as participation from './mock/participationMock';
import { buildQuery } from './query';
import type { Club, ClubFilters, CreateClubInput } from './types';

export function getClubs(filters: ClubFilters): Promise<Club[]> {
  return USE_MOCKS ? mock.getClubs(filters) : api.get(`/clubs${buildQuery(filters)}`);
}

export const getClub = (id: string): Promise<Club> => (USE_MOCKS ? mock.getClub(id) : api.get(`/clubs/${id}`));

export function createClub(input: CreateClubInput): Promise<Club> {
  return USE_MOCKS ? mock.createClub(input) : api.post('/clubs', input);
}

export function cancelClub(id: string): Promise<void> {
  return USE_MOCKS ? mock.cancelClub(id) : api.del(`/clubs/${id}`);
}

export function applyToClub(clubId: string, message: string): Promise<void> {
  return USE_MOCKS ? participation.applyToClub(clubId, message) : api.post(`/clubs/${clubId}/applications`, { message });
}

export function leaveClub(clubId: string): Promise<void> {
  return USE_MOCKS ? participation.leaveClub(clubId) : api.del(`/clubs/${clubId}/participation`);
}

export function withdrawApplication(applicationId: string): Promise<void> {
  return USE_MOCKS ? participation.withdrawApplication(applicationId) : api.del(`/applications/${applicationId}`);
}
