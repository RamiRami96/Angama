import { USE_MOCKS } from '@/shared/config';
import { api } from './client';
import * as mock from './mock/requestsMock';
import { buildQuery } from './query';
import type { JoinRequest, Page, ReviewStatus } from './types';

export function getJoinRequests(clubId: string, page: number): Promise<Page<JoinRequest>> {
  return USE_MOCKS ? mock.getJoinRequests(clubId, page) : api.get(`/clubs/${clubId}/requests${buildQuery({ page })}`);
}

export function reviewRequest(requestId: string, status: ReviewStatus): Promise<void> {
  return USE_MOCKS ? mock.reviewRequest(requestId, status) : api.patch(`/requests/${requestId}`, { status });
}
