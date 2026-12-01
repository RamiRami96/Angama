import type { JoinRequest, Page, ReviewStatus } from '../types';
import { db, pageOf, requestsOf } from './db';
import { fail, reply } from './delay';

export function getJoinRequests(clubId: string, page: number): Promise<Page<JoinRequest>> {
  return reply(pageOf(requestsOf(clubId), page));
}

export function reviewRequest(requestId: string, status: ReviewStatus): Promise<void> {
  const clubId = Object.keys(db.requests).find((id) => db.requests[id].some((r) => r.id === requestId));
  const club = db.clubs.find((c) => c.id === clubId);
  if (!clubId || !club) return fail(404, 'Request not found');
  db.requests[clubId] = db.requests[clubId].filter((r) => r.id !== requestId);
  if (status === 'approved') club.seatsTaken = Math.min(club.seatsTotal, club.seatsTaken + 1);
  return reply(undefined);
}
