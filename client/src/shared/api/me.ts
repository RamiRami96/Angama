import { api } from './client';
import { buildQuery } from './query';
import type { Application, Club, Notifications, Page, UpdateProfileInput, User } from './types';

export const getMe = (): Promise<User> => api.get('/me');

export function updateProfile(input: UpdateProfileInput): Promise<User> {
  return api.patch('/me', input);
}

export function uploadAvatar(uri: string): Promise<User> {
  const form = new FormData();
  form.append('file', { uri, name: 'avatar.jpg', type: 'image/jpeg' } as unknown as Blob);
  return api.post('/me/avatar', form);
}

export function getMyApplications(): Promise<Application[]> {
  return api.get('/me/applications');
}

export function getNotifications(): Promise<Notifications> {
  return api.get('/me/notifications');
}

export function readNotifications(): Promise<void> {
  return api.post('/me/notifications/read');
}

export function getGoingClubs(cursor?: string): Promise<Page<Club>> {
  return api.get(`/me/going${buildQuery({ cursor })}`);
}

export function deleteAccount(password: string): Promise<void> {
  return api.del('/me', { password });
}

export function forgetPushToken(token: string): Promise<void> {
  return api.del(`/me/push-token/${encodeURIComponent(token)}`);
}

export function registerPushToken(token: string): Promise<void> {
  return api.post('/me/push-token', { token });
}
