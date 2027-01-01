import { NotFoundException } from '@nestjs/common';
import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { TelegramMessages } from '../../telegram/telegram.messages.js';
import { DeleteClubCommand } from './delete-club.command.js';
import { DeleteClubHandler } from './delete-club.handler.js';

describe('DeleteClubHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const messages = { queue: vi.fn(), sendNow: vi.fn() };
  const cache = { invalidate: vi.fn() };
  let handler: DeleteClubHandler;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new DeleteClubHandler(prisma as unknown as PrismaService, cache as unknown as CacheService, messages as unknown as TelegramMessages);
  });

  describe('execute', () => {
    it('throws 404 when the club does not exist or is not yours', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new DeleteClubCommand('c1', 'u1'))).rejects.toThrow(NotFoundException);
    });

    it('deletes only your own club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hasStarted: false }]).mockResolvedValueOnce([]);

      await handler.execute(new DeleteClubCommand('c1', 'u1'));

      expect(prisma.$queryRaw.mock.calls[0].slice(1)).toEqual(['u1', 'c1']);
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['c1']);
    });

    it('invalidates the club list after the club is deleted', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hasStarted: false }]).mockResolvedValueOnce([]);

      await handler.execute(new DeleteClubCommand('c1', 'u1'));

      expect(cache.invalidate).toHaveBeenCalledWith('clubs');
    });

    it('leaves the club list alone when nothing was deleted', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new DeleteClubCommand('c1', 'u1'))).rejects.toThrow(NotFoundException);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });
});
