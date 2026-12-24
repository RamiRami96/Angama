import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { ClubFiltersDto } from '../dto/club-filters.dto.js';
import { FindClubsHandler } from './find-clubs.handler.js';
import { FindClubsQuery } from './find-clubs.query.js';

describe('FindClubsHandler', () => {
  const prisma = { $queryRaw: vi.fn() };
  const cache = { remember: vi.fn() };
  let handler: FindClubsHandler;

  const firstCallValues = () => prisma.$queryRaw.mock.calls[0].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    cache.remember.mockImplementation((_group, _key, _ttl, load) => load());
    handler = new FindClubsHandler(prisma as unknown as PrismaService, cache as unknown as CacheService);
  });

  describe('execute', () => {
    it('nests the organizer inside each club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([
        { id: 'c1', title: 'Zebra', organizerId: 'h1', organizerName: 'Hosty' },
        { id: 'c2', title: 'Mafia', organizerId: 'h2', organizerName: 'Dana' },
      ]);

      await expect(handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'))).resolves.toEqual([
        { id: 'c1', title: 'Zebra', organizer: { id: 'h1', name: 'Hosty' } },
        { id: 'c2', title: 'Mafia', organizer: { id: 'h2', name: 'Dana' } },
      ]);
    });

    it('does not leave the flat organizer fields on the club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1', organizerId: 'h1', organizerName: 'Hosty' }]);

      const [club] = await handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'));

      expect(club).not.toHaveProperty('organizerId');
      expect(club).not.toHaveProperty('organizerName');
    });

    it('returns an empty list when there are no clubs', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'))).resolves.toEqual([]);
    });

    it('sends the user id for myStatus', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'));

      expect(firstCallValues()).toContain('u1');
    });

    it('passes empty filters as null so the query ignores them', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({} as ClubFiltersDto, 'u1'));

      expect(firstCallValues()).toEqual(['u1', 'u1', null, null, null, null, null, '%%', false, false, false]);
    });

    it('passes the filters through', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ type: 'game', language: 'German', date: '2026-12-20', online: 'true', week: 'true', freeSeats: 'true' }, 'u1'));

      expect(firstCallValues()).toEqual(['u1', 'u1', 'game', 'German', '2026-12-20', '2026-12-20', '2026-12-20', '%%', true, true, true]);
    });

    it('turns on only the online filter when only online is sent', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ online: 'true' }, 'u1'));

      expect(firstCallValues().slice(8)).toEqual([true, false, false]);
    });

    it('turns on only the week filter when only week is sent', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ week: 'true' }, 'u1'));

      expect(firstCallValues().slice(8)).toEqual([false, true, false]);
    });

    it('trims the search text and wraps it in %', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ search: '  zebra ' }, 'u1'));

      expect(firstCallValues()).toContain('%zebra%');
    });

    it('escapes %, _ and \\ so they are searched literally', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await handler.execute(new FindClubsQuery({ search: '100%_a\\b' }, 'u1'));

      expect(firstCallValues()).toContain('%100\\%\\_a\\\\b%');
    });

    it('keeps a separate cache entry for every user and every set of filters', async () => {
      prisma.$queryRaw.mockResolvedValue([]);

      await handler.execute(new FindClubsQuery({ language: 'English' } as ClubFiltersDto, 'u1'));
      await handler.execute(new FindClubsQuery({ language: 'English' } as ClubFiltersDto, 'u2'));
      await handler.execute(new FindClubsQuery({ language: 'German' } as ClubFiltersDto, 'u1'));

      const keys = cache.remember.mock.calls.map(([, key]) => key);
      expect(new Set(keys).size).toBe(3);
    });
  });
});
