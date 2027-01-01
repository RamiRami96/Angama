import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { TelegramMessages } from '../../telegram/telegram.messages.js';
import { ApplyToClubCommand } from './apply-to-club.command.js';
import { ApplyToClubHandler } from './apply-to-club.handler.js';

describe('ApplyToClubHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const messages = { queue: vi.fn(), sendNow: vi.fn() };
  let handler: ApplyToClubHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new ApplyToClubHandler(
      prisma as unknown as PrismaService,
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

    it('throws 400 for a message of 501 characters', async () => {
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
      expect(valuesOf(1)).toEqual(['u1', 'c1', 'hi']);
    });

    it('sends the host a message with the club title and the request', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }]).mockResolvedValueOnce([{ id: 'a1' }]);

      await handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'));

      expect(messages.queue).toHaveBeenCalledWith({ userId: 'host', type: 'request_received', clubTitle: 'Chess', requestId: 'a1' }, prisma);
      expect(messages.sendNow).toHaveBeenCalledWith({ userId: 'host', type: 'request_received', clubTitle: 'Chess', requestId: 'a1' });
    });

    it('sends no message when the application is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', isFull: false }]).mockResolvedValueOnce([]);

      await expect(handler.execute(new ApplyToClubCommand('c1', 'u1', 'hi'))).rejects.toThrow('You already applied');

      expect(messages.queue).not.toHaveBeenCalled();
      expect(messages.sendNow).not.toHaveBeenCalled();
    });
  });
});
