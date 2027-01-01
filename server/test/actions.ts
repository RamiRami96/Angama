import type { INestApplication } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApplyToClubCommand } from '../src/applications/commands/apply-to-club.command.js';
import { LeaveClubCommand } from '../src/applications/commands/leave-club.command.js';
import { ReviewRequestCommand } from '../src/applications/commands/review-request.command.js';
import { WithdrawApplicationCommand } from '../src/applications/commands/withdraw-application.command.js';
import { FindRequestsQuery } from '../src/applications/queries/find-requests.query.js';
import { CreateClubCommand } from '../src/clubs/commands/create-club.command.js';
import { DeleteClubCommand } from '../src/clubs/commands/delete-club.command.js';
import type { ClubFiltersDto } from '../src/clubs/dto/club-filters.dto.js';
import type { CreateClubDto } from '../src/clubs/dto/create-club.dto.js';
import { FindClubQuery } from '../src/clubs/queries/find-club.query.js';
import { FindClubsQuery } from '../src/clubs/queries/find-clubs.query.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// What users do, as the bot does it: with commands and queries, not through HTTP.

export const addUser = async (app: INestApplication, name = 'Test User') => (await app.get(PrismaService).user.create({ data: { name } })).id;

export const addClub = (app: INestApplication, hostId: string, overrides: Partial<CreateClubDto> = {}) =>
  app.get(CommandBus).execute(new CreateClubCommand(hostId, {
    title: 'Zebra',
    description: 'Practice English together',
    type: 'speaking',
    startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    durationMin: 60,
    seatsTotal: 5,
    language: 'English',
    place: 'Online',
    interestIds: [1],
    ...overrides,
  }));

export const deleteClub = (app: INestApplication, hostId: string, clubId: string) =>
  app.get(CommandBus).execute(new DeleteClubCommand(clubId, hostId));

export const findClub = (app: INestApplication, userId: string, clubId: string) =>
  app.get(QueryBus).execute(new FindClubQuery(clubId, userId));

export const findClubs = (app: INestApplication, userId: string, filters: ClubFiltersDto = {}) =>
  app.get(QueryBus).execute(new FindClubsQuery(filters, userId));

// Returns the saved request.
export const applyTo = async (app: INestApplication, userId: string, clubId: string, message = 'Please let me in') => {
  await app.get(CommandBus).execute(new ApplyToClubCommand(clubId, userId, message));

  return app.get(PrismaService).application.findUniqueOrThrow({ where: { userId_clubId: { userId, clubId } } });
};

export const withdraw = (app: INestApplication, userId: string, requestId: string) =>
  app.get(CommandBus).execute(new WithdrawApplicationCommand(requestId, userId));

export const leave = (app: INestApplication, userId: string, clubId: string) =>
  app.get(CommandBus).execute(new LeaveClubCommand(clubId, userId));

export const findRequests = (app: INestApplication, hostId: string, clubId: string, cursor?: string) =>
  app.get(QueryBus).execute(new FindRequestsQuery(clubId, hostId, cursor));

export const answer = (app: INestApplication, hostId: string, requestId: string, status: 'approved' | 'declined') =>
  app.get(CommandBus).execute(new ReviewRequestCommand(requestId, hostId, status));
