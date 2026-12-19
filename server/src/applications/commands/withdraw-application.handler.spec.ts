import { NotFoundException } from '@nestjs/common';
import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { WithdrawApplicationCommand } from './withdraw-application.command.js';
import { WithdrawApplicationHandler } from './withdraw-application.handler.js';

describe('WithdrawApplicationHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { remember: vi.fn(), invalidate: vi.fn() };
  let handler: WithdrawApplicationHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    handler = new WithdrawApplicationHandler(prisma as unknown as PrismaService, cache as unknown as CacheService);
  });

  describe('execute', () => {
    it('throws 404 when nothing was deleted (not yours, not pending or unknown)', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new WithdrawApplicationCommand('a1', 'u1'))).rejects.toThrow(NotFoundException);
    });

    it('returns the deleted application', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'a1' }]);

      await expect(handler.execute(new WithdrawApplicationCommand('a1', 'u1'))).resolves.toEqual({ id: 'a1' });
      expect(valuesOf(0)).toEqual(['a1', 'u1']);
    });

    it('invalidates the club list after the application is withdrawn', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'a1' }]);

      await handler.execute(new WithdrawApplicationCommand('a1', 'u1'));

      expect(cache.invalidate).toHaveBeenCalledWith('clubs');
    });

    it('leaves the club list alone when the command is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new WithdrawApplicationCommand('a1', 'u1'))).rejects.toThrow();

      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });
});
