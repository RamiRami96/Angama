import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { PushService } from '../../push/push.service.js';
import type { TelegramMessages } from '../../telegram/telegram.messages.js';
import type { RequestsStream } from '../requests.stream.js';
import { ApplyToClubCommand } from './apply-to-club.command.js';
import { ApplyToClubHandler } from './apply-to-club.handler.js';

describe('ApplyToClubHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const stream = { emit: vi.fn() };
  const push = { queue: vi.fn(), sendNow: vi.fn() };
  const messages = { queue: vi.fn(), sendNow: vi.fn() };
  let handler: ApplyToClubHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new ApplyToClubHandler(
      prisma as unknown as PrismaService,
      stream as unknown as RequestsStream,
      push as unknown as PushService,
      messages as unknown as TelegramMessages,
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

    it('throws 409 when the club has started, and does not insert', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', isFull: false, hasStarted: true }]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow(ConflictException);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('throws 400 for a message of 501 characters, also when no HTTP check ran before', async () => {
      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'x'.repeat(501)))).rejects.toThrow(BadRequestException);
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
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
  });
});
