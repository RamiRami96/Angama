import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { PushService } from '../../push/push.service.js';
import type { TelegramMessages } from '../../telegram/telegram.messages.js';
import { ReviewRequestCommand } from './review-request.command.js';
import { ReviewRequestHandler } from './review-request.handler.js';

describe('ReviewRequestHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { remember: vi.fn(), invalidate: vi.fn() };
  const push = { queue: vi.fn(), sendNow: vi.fn() };
  const messages = { queue: vi.fn(), sendNow: vi.fn() };
  let handler: ReviewRequestHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new ReviewRequestHandler(prisma as unknown as PrismaService, cache as unknown as CacheService, push as unknown as PushService, messages as unknown as TelegramMessages);
  });

  describe('execute', () => {
    const pending = { status: 'pending', clubId: 'c1', hostId: 'host', title: 'Chess', seatsTotal: 2 };

    it('throws 404 when the request does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'host', 'approved'))).rejects.toThrow(NotFoundException);
    });

    it('throws 403 when the user is not the host', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'stranger', 'approved'))).rejects.toThrow(ForbiddenException);
    });

    it('throws 409 when the request was already reviewed', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ ...pending, status: 'approved' }]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'))).rejects.toThrow('Request already reviewed');
    });

    it('throws 409 when approving into a full club and does not update', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ taken: 2 }]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'host', 'approved'))).rejects.toThrow('This club is full');
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    });

    it('still allows declining when the club is full', async () => {
      const updated = { id: 'a1', status: 'declined' };
      prisma.$queryRaw
        .mockResolvedValueOnce([pending])
        .mockResolvedValueOnce([updated]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'))).resolves.toEqual(updated);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    });

    it('approves a pending request', async () => {
      const updated = { id: 'a1', status: 'approved' };
      prisma.$queryRaw
        .mockResolvedValueOnce([pending])
        .mockResolvedValueOnce([{ taken: 1 }])
        .mockResolvedValueOnce([updated]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'host', 'approved'))).resolves.toEqual(updated);
      expect(valuesOf(1)).toEqual(['c1']);
      expect(valuesOf(2)).toEqual(['approved', 'a1', 'request_approved', 'Chess']);
    });

    it('sends the guest a push with the answer and the club title', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ taken: 0 }]).mockResolvedValueOnce([{ id: 'a1', userId: 'guest' }]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'approved'));

      expect(push.queue).toHaveBeenCalledWith({ userId: 'guest', title: 'You are in', body: 'Chess' }, prisma);
      expect(push.sendNow).toHaveBeenCalledWith({ userId: 'guest', title: 'You are in', body: 'Chess' });
    });

    it('sends a "declined" push when the host declines', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ id: 'a1', userId: 'guest' }]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'));

      expect(push.queue).toHaveBeenCalledWith({ userId: 'guest', title: 'Request declined', body: 'Chess' }, prisma);
      expect(push.sendNow).toHaveBeenCalledWith({ userId: 'guest', title: 'Request declined', body: 'Chess' });
    });

    it('sends no push when the command is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ ...pending, status: 'approved' }]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'))).rejects.toThrow();

      expect(push.queue).not.toHaveBeenCalled();
      expect(push.sendNow).not.toHaveBeenCalled();
    });

    it('invalidates the club list after a request is approved, because a seat is taken', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ taken: 0 }]).mockResolvedValueOnce([{ id: 'a1' }]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'approved'));

      expect(cache.invalidate).toHaveBeenCalledWith('clubs');
    });

    it('leaves the club list alone after a decline, because no seat is taken', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ id: 'a1' }]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'));

      expect(cache.invalidate).not.toHaveBeenCalled();
    });

    it('leaves the club list alone when the command is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ ...pending, status: 'approved' }]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'))).rejects.toThrow();

      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });
});
