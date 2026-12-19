import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { FindRequestsHandler } from './find-requests.handler.js';
import { FindRequestsQuery } from './find-requests.query.js';

describe('FindRequestsHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  let handler: FindRequestsHandler;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    handler = new FindRequestsHandler(prisma as unknown as PrismaService);
  });

  describe('execute', () => {
    const items = [{ id: 'a1', clubId: 'c1', message: 'hi', userId: 'u2', userName: 'Gina', interests: ['English'] }];
    const nested = [
      { id: 'a1', clubId: 'c1', message: 'hi', user: { id: 'u2', name: 'Gina', interests: ['English'] } },
    ];

    it('throws 404 when the club does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new FindRequestsQuery('c1', 'u1', undefined))).rejects.toThrow(NotFoundException);
    });

    it('throws 403 when the user is not the host', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'someone-else' }]);

      await expect(handler.execute(new FindRequestsQuery('c1', 'u1', undefined))).rejects.toThrow(ForbiddenException);
    });

    it('returns the first page with nextPage when there are more', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'u1' }])
        .mockResolvedValueOnce(items)
        .mockResolvedValueOnce([{ total: 7n }]);

      const result = await handler.execute(new FindRequestsQuery('c1', 'u1', undefined));

      expect(result).toEqual({ items: nested, nextPage: 2, total: 7 });
      expect(valuesOf(1)).toEqual(['c1', 5, 0]);
    });

    it('returns nextPage null on the last page and uses the right offset', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'u1' }])
        .mockResolvedValueOnce(items)
        .mockResolvedValueOnce([{ total: 7n }]);

      const result = await handler.execute(new FindRequestsQuery('c1', 'u1', '2'));

      expect(result.nextPage).toBeNull();
      expect(valuesOf(1)).toEqual(['c1', 5, 5]);
    });

    it.each(['abc', '0', '-3'])('falls back to page 1 for page=%s', async (page) => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'u1' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ total: 0n }]);

      await handler.execute(new FindRequestsQuery('c1', 'u1', page));

      expect(valuesOf(1)).toEqual(['c1', 5, 0]);
    });
  });
});
