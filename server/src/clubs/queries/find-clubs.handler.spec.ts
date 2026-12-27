import type { CacheService } from '../../cache/cache.service.js';
import { encodeCursor } from '../../common/cursor.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { ReadService } from '../../prisma/read.service.js';
import type { ClubFiltersDto } from '../dto/club-filters.dto.js';
import { FindClubsHandler } from './find-clubs.handler.js';
import { FindClubsQuery } from './find-clubs.query.js';

describe('FindClubsHandler', () => {
  const prisma = { $queryRaw: vi.fn() };
  const cache = { remember: vi.fn() };
  const reads = { read: vi.fn() };
  let handler: FindClubsHandler;

  const firstCallValues = () => prisma.$queryRaw.mock.calls[0].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    reads.read.mockImplementation((_key, work) => work(prisma));
    prisma.$queryRaw.mockResolvedValue([]);
    cache.remember.mockImplementation((_group, _key, _ttl, load) => load());
    handler = new FindClubsHandler(prisma as unknown as PrismaService, cache as unknown as CacheService, reads as unknown as ReadService);
  });

  describe('execute', () => {
    it('nests the organizer inside each club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([
        { id: 'c1', title: 'Zebra', organizerId: 'h1', organizerName: 'Hosty' },
        { id: 'c2', title: 'Mafia', organizerId: 'h2', organizerName: 'Dana' },
      ]);

      await expect(handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'))).resolves.toEqual({ nextCursor: null, items: [
        { id: 'c1', title: 'Zebra', organizer: { id: 'h1', name: 'Hosty' }, myStatus: 'none' },
        { id: 'c2', title: 'Mafia', organizer: { id: 'h2', name: 'Dana' }, myStatus: 'none' },
      ] });
    });

    it('does not leave the flat organizer fields on the club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1', organizerId: 'h1', organizerName: 'Hosty' }]);

      const { items: [club] } = await handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'));

      expect(club).not.toHaveProperty('organizerId');
      expect(club).not.toHaveProperty('organizerName');
    });

    it('returns an empty list when there are no clubs', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'))).resolves.toEqual({ items: [], nextCursor: null });
    });

    it('adds the status of the user to each club', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([
          { id: 'c1', organizerId: 'u1', organizerName: 'Me' },
          { id: 'c2', organizerId: 'h2', organizerName: 'Dana' },
          { id: 'c3', organizerId: 'h3', organizerName: 'Hosty' },
        ])
        .mockResolvedValueOnce([{ clubId: 'c2', status: 'approved' }]);

      const { items } = await handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'));

      expect(items.map(({ id, myStatus }) => [id, myStatus])).toEqual([['c1', 'host'], ['c2', 'approved'], ['c3', 'none']]);
      expect(prisma.$queryRaw.mock.calls[1].slice(1)).toEqual(['u1', ['c1', 'c2', 'c3']]);
    });

    it('passes empty filters as null so the query ignores them', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'));

      expect(firstCallValues()).toEqual([null, null, null, null, null, null, null, null, null, null, false, false, false, null, null, null, 21]);
    });

    it('passes the filters through', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ type: 'game', language: 'German', date: '2026-12-20', online: 'true', week: 'true', freeSeats: 'true' }, 'u1'));

      expect(firstCallValues()).toEqual(['game', 'game', 'German', 'German', '2026-12-20', '2026-12-20', '2026-12-20', null, null, null, true, true, true, null, null, null, 21]);
    });

    it('turns on only the online filter when only online is sent', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ online: 'true' }, 'u1'));

      expect(firstCallValues().slice(10, 13)).toEqual([true, false, false]);
    });

    it('turns on only the week filter when only week is sent', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ week: 'true' }, 'u1'));

      expect(firstCallValues().slice(10, 13)).toEqual([false, true, false]);
    });

    it('shows 20 clubs and points at the last one when there are more', async () => {
      const startsAt = new Date('2030-01-15T18:00:00.000Z');
      prisma.$queryRaw.mockResolvedValueOnce(Array.from({ length: 21 }, (_, n) => ({ id: `c${n + 1}`, startsAt })));

      const result = await handler.execute(new FindClubsQuery({}, 'u1'));

      expect(result.items).toHaveLength(20);
      expect(result.nextCursor).toBe(encodeCursor(startsAt, 'c20'));
    });

    it('continues after the cursor', async () => {
      const startsAt = new Date('2030-01-15T18:00:00.000Z');
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ cursor: encodeCursor(startsAt, 'c20') }, 'u1'));

      expect(firstCallValues().slice(13)).toEqual([startsAt.toISOString(), startsAt.toISOString(), 'c20', 21]);
    });

    it('trims the search text and wraps it in %', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ search: '  zebra ' }, 'u1'));

      expect(firstCallValues()).toContain('%zebra%');
      expect(firstCallValues()).toContain('zebra');
    });

    it('escapes %, _ and \\ so they are searched literally', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ search: '100%_a\\b' }, 'u1'));

      expect(firstCallValues()).toContain('%100\\%\\_a\\\\b%');
    });

    it('keeps one cache entry for every set of filters, shared by all users', async () => {
      prisma.$queryRaw.mockResolvedValue([]);

      await handler.execute(new FindClubsQuery({ language: 'English' } as ClubFiltersDto, 'u1'));
      await handler.execute(new FindClubsQuery({ language: 'English' } as ClubFiltersDto, 'u2'));
      await handler.execute(new FindClubsQuery({ language: 'German' } as ClubFiltersDto, 'u1'));

      const keys = cache.remember.mock.calls.map(([, key]) => key);
      expect(new Set(keys).size).toBe(2);
    });
  });
});
