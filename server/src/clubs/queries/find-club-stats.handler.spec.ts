import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { FindClubStatsHandler } from './find-club-stats.handler.js';
import { FindClubStatsQuery } from './find-club-stats.query.js';

describe('FindClubStatsHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $transaction: vi.fn() };
  const totals = { total: 3, pending: 1, approved: 1, declined: 1, approvalRate: 50 };
  let handler: FindClubStatsHandler;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new FindClubStatsHandler(prisma as unknown as PrismaService);
  });

  it('throws 404 when the club does not exist', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([]);

    await expect(handler.execute(new FindClubStatsQuery('c1', 'host'))).rejects.toThrow(NotFoundException);
  });

  it('throws 403 when the user is not the host, and does not count the weeks', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'someone-else', ...totals }]);

    await expect(handler.execute(new FindClubStatsQuery('c1', 'host'))).rejects.toThrow(ForbiddenException);
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it('returns the totals with the weeks, without the host id, from one snapshot', async () => {
    const weeks = [{ week: '2026-12-21', applications: 3, change: 3, runningTotal: 3 }];
    prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', ...totals }]).mockResolvedValueOnce(weeks);

    await expect(handler.execute(new FindClubStatsQuery('c1', 'host'))).resolves.toEqual({ ...totals, weeks });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'RepeatableRead' });
  });
});
