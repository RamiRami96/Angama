import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { TelegramMessages } from '../../telegram/telegram.messages.js';
import { LeaveClubCommand } from './leave-club.command.js';
import { LeaveClubHandler } from './leave-club.handler.js';

describe('LeaveClubHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { invalidate: vi.fn() };
  const messages = { queue: vi.fn(), sendNow: vi.fn() };
  let handler: LeaveClubHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new LeaveClubHandler(prisma as unknown as PrismaService, cache as unknown as CacheService, messages as unknown as TelegramMessages);
  });

  describe('execute', () => {
    it('throws 404 when the user is not an approved member', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new LeaveClubCommand('c1', 'u1'))).rejects.toThrow('You are not a member of this club');
    });

    it('deletes only your own application', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host' }]);

      await handler.execute(new LeaveClubCommand('c1', 'u1'));

      expect(valuesOf(0)).toEqual(['c1', 'u1']);
    });

    it('tells the host, inside the transaction and after it', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', title: 'Chess', memberName: 'Gina', hasStarted: false }]);

      await handler.execute(new LeaveClubCommand('c1', 'u1'));

      const message = { userId: 'host', type: 'member_left', clubId: 'c1', clubTitle: 'Chess', memberName: 'Gina' };
      expect(messages.queue).toHaveBeenCalledWith(message, prisma);
      expect(messages.sendNow).toHaveBeenCalledWith(message);
    });

    it('tells nobody when the club has started', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hasStarted: true }]);

      await handler.execute(new LeaveClubCommand('c1', 'u1'));

      expect(messages.queue).not.toHaveBeenCalled();
      expect(messages.sendNow).not.toHaveBeenCalled();
    });

    it('invalidates the club list after the user leaves', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host' }]);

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
