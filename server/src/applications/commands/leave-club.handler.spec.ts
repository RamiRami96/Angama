import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { LeaveClubCommand } from './leave-club.command.js';
import { LeaveClubHandler } from './leave-club.handler.js';

describe('LeaveClubHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { remember: vi.fn(), invalidate: vi.fn() };
  let handler: LeaveClubHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    handler = new LeaveClubHandler(prisma as unknown as PrismaService, cache as unknown as CacheService);
  });

  describe('execute', () => {
    it('throws 404 when the user is not an approved member', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new LeaveClubCommand('c1', 'u1'))).rejects.toThrow('You are not a member of this club');
    });

    it('returns the deleted application', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'a1' }]);

      await expect(handler.execute(new LeaveClubCommand('c1', 'u1'))).resolves.toEqual({ id: 'a1' });
      expect(valuesOf(0)).toEqual(['c1', 'u1']);
    });

    it('invalidates the club list after the user leaves', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'a1' }]);

      await handler.execute(new LeaveClubCommand('c1', 'u1'));

      expect(cache.invalidate).toHaveBeenCalledWith('clubs');
    });

    it('leaves the club list alone when the command is refused', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new LeaveClubCommand('c1', 'u1'))).rejects.toThrow();

      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });
});
