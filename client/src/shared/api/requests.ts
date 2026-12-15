import { api } from './client';
import { buildQuery } from './query';
import type { JoinRequest, Page, ReviewStatus } from './types';

export function getJoinRequests(clubId: string, page: number): Promise<Page<JoinRequest>> {
  return api.get(`/clubs/${clubId}/requests${buildQuery({ page })}`);
}

export function reviewRequest(requestId: string, status: ReviewStatus): Promise<void> {
  return api.patch(`/requests/${requestId}`, { status });
}
