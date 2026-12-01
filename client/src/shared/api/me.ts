import { USE_MOCKS } from '@/shared/config';
import { api } from './client';
import * as mock from './mock/meMock';
import { buildQuery } from './query';
import type { Application, Club, Page, UpdateProfileInput, User } from './types';

export const getMe = (): Promise<User> => (USE_MOCKS ? mock.getMe() : api.get('/me'));

export function updateProfile(input: UpdateProfileInput): Promise<User> {
  return USE_MOCKS ? mock.updateProfile(input) : api.patch('/me', input);
}

export function uploadAvatar(uri: string): Promise<User> {
  if (USE_MOCKS) return mock.uploadAvatar(uri);
  const form = new FormData();
  form.append('file', { uri, name: 'avatar.jpg', type: 'image/jpeg' } as unknown as Blob);
  return api.post('/me/avatar', form);
}

export function getMyApplications(): Promise<Application[]> {
  return USE_MOCKS ? mock.getMyApplications() : api.get('/me/applications');
}

export function getGoingClubs(page: number): Promise<Page<Club>> {
  return USE_MOCKS ? mock.getGoingClubs(page) : api.get(`/me/going${buildQuery({ page })}`);
}
