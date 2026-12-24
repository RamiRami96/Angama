import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { PushService } from '../../push/push.service.js';
import type { RequestsStream } from '../requests.stream.js';
import { ApplyToClubCommand } from './apply-to-club.command.js';
import { ApplyToClubHandler } from './apply-to-club.handler.js';

describe('ApplyToClubHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { remember: vi.fn(), invalidate: vi.fn() };
  const stream = { emit: vi.fn() };
  const push = { queue: vi.fn(), sendNow: vi.fn() };
  let handler: ApplyToClubHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new ApplyToClubHandler(
      prisma as unknown as PrismaService,
      cache as unknown as CacheService,
      stream as unknown as RequestsStream,
      push as unknown as PushService,
    );
  });

  describe('execute', () => {
    it('throws 404 when the club does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow(NotFoundException);
    });

    it('throws 400 when the host applies to their own club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'u1', isFull: false }]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow(BadRequestException);
    });

    it('throws 409 "This club is full" and does not insert', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', isFull: true }]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow('This club is full');
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('throws 409 when the user already applied', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }])
        .mockResolvedValueOnce([]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow('You already applied');
    });

    it('returns the created application', async () => {
      const application = { id: 'a1', userId: 'u1', clubId: 'c1', message: 'hi', status: 'pending' };
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }])
        .mockResolvedValueOnce([application]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).resolves.toEqual(application);
      expect(valuesOf(1)).toEqual(['u1', 'c1', 'hi', 'host', 'Chess']);
    });

    it('invalidates the club list after the application is created', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }]).mockResolvedValueOnce([{ id: 'a1' }]);

      await handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'));

      expect(cache.invalidate).toHaveBeenCalledWith('clubs');
    });

    it('sends a push to the host with the club title', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }]).mockResolvedValueOnce([{ id: 'a1' }]);

      await handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'));

      expect(push.queue).toHaveBeenCalledWith({ userId: 'host', title: 'New request', body: 'Chess' }, prisma);
      expect(push.sendNow).toHaveBeenCalledWith({ userId: 'host', title: 'New request', body: 'Chess' });
    });

    it('sends no push when the application is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }]).mockResolvedValueOnce([]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow('You already applied');

      expect(push.queue).not.toHaveBeenCalled();
      expect(push.sendNow).not.toHaveBeenCalled();
    });

    it('tells the host about the new application', async () => {
      const application = { id: 'a1', userId: 'u1', clubId: 'c1', message: 'hi' };
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }]).mockResolvedValueOnce([application]);

      await handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'));

      expect(stream.emit).toHaveBeenCalledWith('host', application);
    });

    it('publishes nothing when the command is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }]).mockResolvedValueOnce([]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow();

      expect(stream.emit).not.toHaveBeenCalled();
    });

    it('leaves the club list alone when the command is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow();

      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });
});
