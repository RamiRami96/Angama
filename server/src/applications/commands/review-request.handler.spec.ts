import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { TelegramMessages } from '../../telegram/telegram.messages.js';
import { ReviewRequestCommand } from './review-request.command.js';
import { ReviewRequestHandler } from './review-request.handler.js';

describe('ReviewRequestHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { invalidate: vi.fn() };
  const messages = { queue: vi.fn(), sendNow: vi.fn() };
  let handler: ReviewRequestHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new ReviewRequestHandler(prisma as unknown as PrismaService, cache as unknown as CacheService, messages as unknown as TelegramMessages);
  });

  describe('execute', () => {
    const pending = { guestId: 'guest', status: 'pending', clubId: 'c1', hostId: 'host', title: 'Chess', seatsTotal: 2 };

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
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('still allows declining when the club is full', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'));

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1); // the seats are not counted
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['declined', 'a1']);
    });

    it('approves a pending request', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ taken: 1 }]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'approved'));

      expect(valuesOf(1)).toEqual(['c1']);
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['approved', 'a1']);
    });

    it('sends the guest a message with the answer and the club title', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ taken: 0 }]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'approved'));

      expect(messages.queue).toHaveBeenCalledWith({ userId: 'guest', type: 'request_approved', clubTitle: 'Chess' }, prisma);
      expect(messages.sendNow).toHaveBeenCalledWith({ userId: 'guest', type: 'request_approved', clubTitle: 'Chess' });
    });

    it('sends a "declined" message when the host declines', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'));

      expect(messages.queue).toHaveBeenCalledWith({ userId: 'guest', type: 'request_declined', clubTitle: 'Chess' }, prisma);
      expect(messages.sendNow).toHaveBeenCalledWith({ userId: 'guest', type: 'request_declined', clubTitle: 'Chess' });
    });

    it('sends no message when the command is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ ...pending, status: 'approved' }]);

      await expect(handler.execute(new ReviewRequestCommand('a1', 'host', 'declined'))).rejects.toThrow();

      expect(messages.queue).not.toHaveBeenCalled();
      expect(messages.sendNow).not.toHaveBeenCalled();
    });

    it('invalidates the club list after a request is approved, because a seat is taken', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ taken: 0 }]);

      await handler.execute(new ReviewRequestCommand('a1', 'host', 'approved'));

      expect(cache.invalidate).toHaveBeenCalledWith('clubs');
    });

    it('leaves the club list alone after a decline, because no seat is taken', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]);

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
