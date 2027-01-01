import { NotFoundException } from '@nestjs/common';
import { ClubStartedException } from '../../applications/applications.errors.js';
import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { TelegramMessages } from '../../telegram/telegram.messages.js';
import { ClubInPastException, NoInterestsException, TooFewSeatsException } from '../clubs.errors.js';
import { EditClubCommand } from './edit-club.command.js';
import { EditClubHandler } from './edit-club.handler.js';

describe('EditClubHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { invalidate: vi.fn() };
  const messages = { queue: vi.fn(), sendNow: vi.fn() };
  const club = {
    title: 'Chess', description: 'We play', type: 'game', startsAt: new Date('2030-12-20T12:00:00.000Z'), durationMin: 60,
    place: 'Online', language: 'English', seatsTotal: 5, seatsTaken: 2, hasStarted: false,
  };
  let handler: EditClubHandler;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new EditClubHandler(prisma as unknown as PrismaService, cache as unknown as CacheService, messages as unknown as TelegramMessages);
  });

  it.each([
    ['the user does not host this club', [], {}, NotFoundException],
    ['the club has started', [{ ...club, hasStarted: true }], {}, ClubStartedException],
    ['the new start is in the past', [club], { startsAt: '2020-12-20T12:00:00.000Z' }, ClubInPastException],
    ['more people are coming than there are seats', [club], { seatsTotal: 1 }, TooFewSeatsException],
  ])('changes nothing when %s', async (_case, found, changes, error) => {
    prisma.$queryRaw.mockResolvedValueOnce(found);

    await expect(handler.execute(new EditClubCommand('c1', 'host', changes))).rejects.toThrow(error);

    expect(prisma.$executeRaw).not.toHaveBeenCalled();
    expect(messages.queue).not.toHaveBeenCalled();
    expect(cache.invalidate).not.toHaveBeenCalled();
  });

  it.each([
    ['type', { type: 'speaking' }], ['startsAt', { startsAt: '2030-12-21T12:00:00.000Z' }], ['durationMin', { durationMin: 90 }],
    ['place', { place: 'Park' }], ['language', { language: 'Russian' }],
  ] as const)('tells the guests about a new %s', async (_field, changes) => {
    prisma.$queryRaw.mockResolvedValueOnce([club]).mockResolvedValueOnce([{ userId: 'u1' }, { userId: 'u2' }]);

    await handler.execute(new EditClubCommand('c1', 'host', changes));

    expect(messages.queue.mock.calls).toEqual(['u1', 'u2'].map((userId) => [{ userId, type: 'club_changed', clubId: 'c1' }, prisma]));
    expect(messages.sendNow).toHaveBeenCalledTimes(2);
    expect(cache.invalidate).toHaveBeenCalledWith('clubs');
  });

  it('replaces the interests without telling anybody, and refuses to leave none', async () => {
    prisma.$queryRaw.mockResolvedValue([club]);
    prisma.$executeRaw.mockResolvedValue(1);

    await handler.execute(new EditClubCommand('c1', 'host', { interestIds: [2, 3] }));
    expect(prisma.$executeRaw.mock.lastCall!.slice(1)).toEqual(['c1', [2, 3]]);
    expect(messages.queue).not.toHaveBeenCalled();

    prisma.$executeRaw.mockResolvedValue(0);
    await expect(handler.execute(new EditClubCommand('c1', 'host', { interestIds: [] }))).rejects.toThrow(NoInterestsException);
  });

  it.each([
    ['a new title, description or number of seats', { title: 'Go', description: 'We learn', seatsTotal: 2 }],
    ['the same values', { place: 'Online', startsAt: '2030-12-20T12:00:00.000Z' }],
  ])('saves %s without telling anybody', async (_case, changes) => {
    prisma.$queryRaw.mockResolvedValueOnce([club]);

    await handler.execute(new EditClubCommand('c1', 'host', changes));

    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    expect(messages.queue).not.toHaveBeenCalled();
    expect(messages.sendNow).not.toHaveBeenCalled();
  });
});
