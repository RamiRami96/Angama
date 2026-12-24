import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { decodeCursor, encodeCursor } from '../../common/cursor.js';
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
    const at = new Date('2030-01-15T18:00:00.000Z');
    const row = { id: 'a1', clubId: 'c1', message: 'hi', userId: 'u2', userName: 'Gina', interests: ['English'], appliedAt: at };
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

    const answer = (rows: object[], total: bigint) =>
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'u1' }])
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce([{ total }]);

    it('returns everything and no cursor when it fits on one page', async () => {
      answer([row], 1n);

      const result = await handler.execute(new FindRequestsQuery('c1', 'u1', undefined));

      expect(result).toEqual({ items: nested, nextCursor: null, total: 1 });
      expect(valuesOf(1)).toEqual(['c1', null, null, null, 6]);
    });

    it('asks for one row more, hides it and points at the last row shown', async () => {
      answer([1, 2, 3, 4, 5, 6].map((n) => ({ ...row, id: `a${n}` })), 7n);

      const result = await handler.execute(new FindRequestsQuery('c1', 'u1', undefined));

      expect(result.items.map((item) => item.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
      expect(decodeCursor(result.nextCursor ?? '')).toEqual({ at: at.toISOString(), id: 'a5' });
    });

    it('continues after the cursor', async () => {
      answer([], 7n);

      await handler.execute(new FindRequestsQuery('c1', 'u1', encodeCursor(at, 'a5')));

      expect(valuesOf(1)).toEqual(['c1', at.toISOString(), at.toISOString(), 'a5', 6]);
    });

    it('refuses a broken cursor without asking the database', async () => {
      await expect(handler.execute(new FindRequestsQuery('c1', 'u1', '2'))).rejects.toThrow(BadRequestException);
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });
  });
});
