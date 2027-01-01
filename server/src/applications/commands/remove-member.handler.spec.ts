import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { TelegramMessages } from '../../telegram/telegram.messages.js';
import { ClubStartedException, NotMemberException } from '../applications.errors.js';
import { RemoveMemberCommand } from './remove-member.command.js';
import { RemoveMemberHandler } from './remove-member.handler.js';

describe('RemoveMemberHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { invalidate: vi.fn() };
  const messages = { queue: vi.fn(), sendNow: vi.fn() };
  const member = { status: 'approved', hostId: 'host', title: 'Chess', hasStarted: false };
  let handler: RemoveMemberHandler;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new RemoveMemberHandler(prisma as unknown as PrismaService, cache as unknown as CacheService, messages as unknown as TelegramMessages);
  });

  it.each([
    ['the request does not exist', [], NotFoundException],
    ['the user is not the host', [{ ...member, hostId: 'other' }], ForbiddenException],
    ['the guest is not a member', [{ ...member, status: 'pending' }], NotMemberException],
    ['the club has started', [{ ...member, hasStarted: true }], ClubStartedException],
  ])('changes nothing when %s', async (_case, found, error) => {
    prisma.$queryRaw.mockResolvedValueOnce(found);

    await expect(handler.execute(new RemoveMemberCommand('a1', 'host'))).rejects.toThrow(error);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(messages.queue).not.toHaveBeenCalled();
    expect(messages.sendNow).not.toHaveBeenCalled();
    expect(cache.invalidate).not.toHaveBeenCalled();
  });

  it('declines the request, tells the guest and refreshes the club list', async () => {
    const row = { id: 'a1', userId: 'guest', status: 'declined' };
    prisma.$queryRaw.mockResolvedValueOnce([member]).mockResolvedValueOnce([row]);

    await expect(handler.execute(new RemoveMemberCommand('a1', 'host'))).resolves.toEqual(row);

    const message = { userId: 'guest', type: 'member_removed', clubTitle: 'Chess' };
    expect(messages.queue).toHaveBeenCalledWith(message, prisma);
    expect(messages.sendNow).toHaveBeenCalledWith(message);
    expect(cache.invalidate).toHaveBeenCalledWith('clubs');
  });
});
