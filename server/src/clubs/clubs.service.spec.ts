import { ConflictException, NotFoundException } from '@nestjs/common';
import { ClubsService } from './clubs.service.js';
import type { CacheService } from '../cache/cache.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { ClubFiltersDto } from './dto/club-filters.dto.js';
import type { CreateClubDto } from './dto/create-club.dto.js';

describe('ClubsService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { remember: vi.fn(), invalidate: vi.fn() };
  let service: ClubsService;

  // values passed into the first $queryRaw call (the first argument is the SQL text)
  const firstCallValues = () => prisma.$queryRaw.mock.calls[0].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    cache.remember.mockImplementation((_group, _key, _ttl, load) => load());
    service = new ClubsService(prisma as unknown as PrismaService, cache as unknown as CacheService);
  });

  describe('findAll', () => {
    it('nests the organizer inside each club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([
        { id: 'c1', title: 'Zebra', organizerId: 'h1', organizerName: 'Hosty' },
        { id: 'c2', title: 'Mafia', organizerId: 'h2', organizerName: 'Dana' },
      ]);

      await expect(service.findAll({} as ClubFiltersDto, 'u1')).resolves.toEqual([
        { id: 'c1', title: 'Zebra', organizer: { id: 'h1', name: 'Hosty' } },
        { id: 'c2', title: 'Mafia', organizer: { id: 'h2', name: 'Dana' } },
      ]);
    });

    it('does not leave the flat organizer fields on the club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1', organizerId: 'h1', organizerName: 'Hosty' }]);

      const [club] = await service.findAll({} as ClubFiltersDto, 'u1');

      expect(club).not.toHaveProperty('organizerId');
      expect(club).not.toHaveProperty('organizerName');
    });

    it('returns an empty list when there are no clubs', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.findAll({} as ClubFiltersDto, 'u1')).resolves.toEqual([]);
    });

    it('sends the user id for myStatus', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll({} as ClubFiltersDto, 'u1');

      expect(firstCallValues()).toContain('u1');
    });

    it('passes empty filters as null so COALESCE ignores them', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll({} as ClubFiltersDto, 'u1');

      expect(firstCallValues()).toEqual(['u1', 'u1', null, null, null, '%%', false, false, false]);
    });

    it('passes the filters through', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll(
        { type: 'game', language: 'German', date: '2026-12-20', online: 'true', week: 'true', freeSeats: 'true' },
        'u1',
      );

      expect(firstCallValues()).toEqual(['u1', 'u1', 'game', 'German', '2026-12-20', '%%', true, true, true]);
    });

    it('turns on only the online filter when only online is sent', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll({ online: 'true' }, 'u1');

      // [online, week, freeSeats]
      expect(firstCallValues().slice(6)).toEqual([true, false, false]);
    });

    it('turns on only the week filter when only week is sent', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll({ week: 'true' }, 'u1');

      expect(firstCallValues().slice(6)).toEqual([false, true, false]);
    });

    it('trims the search text and wraps it in %', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll({ search: '  zebra ' }, 'u1');

      expect(firstCallValues()).toContain('%zebra%');
    });

    it('escapes %, _ and \\ so they are searched literally', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll({ search: '100%_a\\b' }, 'u1');

      expect(firstCallValues()).toContain('%100\\%\\_a\\\\b%');
    });
  });

  describe('findOne', () => {
    it('throws 404 when the club does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.findOne('nope', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('returns the club with the organizer nested', async () => {
      const club = { id: 'c1', myStatus: 'host', organizerId: 'h1', organizerName: 'Hosty' };
      prisma.$queryRaw.mockResolvedValueOnce([club]);

      await expect(service.findOne('c1', 'u1')).resolves.toEqual({
        id: 'c1',
        myStatus: 'host',
        organizer: { id: 'h1', name: 'Hosty' },
      });
      expect(firstCallValues()).toEqual(['u1', 'u1', 'c1']);
    });
  });

  describe('create', () => {
    const dto: CreateClubDto = {
      title: 'Zebra',
      description: 'Talk',
      type: 'speaking',
      startsAt: '2026-12-20T12:00:00.000Z',
      durationMin: 60,
      seatsTotal: 6,
      language: 'English',
      place: 'Online',
      interests: ['English', 'Debate'],
    };

    it('throws 409 when the user already hosts a club and links no interests', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.create(dto, 'u1')).rejects.toThrow('You already host a club');
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('inserts the club with the user as host and converts startsAt to a Date', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]).mockResolvedValueOnce([{ id: 'c1' }]);

      await service.create(dto, 'u1');

      const values = firstCallValues();
      expect(values[0]).toBe('u1');
      expect(values[3]).toBe('Talk');
      expect(values[4]).toEqual(new Date('2026-12-20T12:00:00.000Z'));
    });

    it('links the interests and returns the full club from findOne', async () => {
      const club = { id: 'c1', title: 'Zebra', seatsTaken: 0, myStatus: 'host', organizerId: 'u1', organizerName: 'Hosty' };
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]).mockResolvedValueOnce([club]);

      await expect(service.create(dto, 'u1')).resolves.toEqual({
        id: 'c1',
        title: 'Zebra',
        seatsTaken: 0,
        myStatus: 'host',
        organizer: { id: 'u1', name: 'Hosty' },
      });
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('loads the new club by its id for the same user', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]).mockResolvedValueOnce([{ id: 'c1' }]);

      await service.create(dto, 'u1');

      // 2nd query is findOne: u1 twice for myStatus, then the club id
      expect(prisma.$queryRaw.mock.calls[1].slice(1)).toEqual(['u1', 'u1', 'c1']);
    });

    it('does not load the club when creating failed', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.create(dto, 'u1')).rejects.toThrow(ConflictException);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('skips linking when there are no interests', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]).mockResolvedValueOnce([{ id: 'c1' }]);

      await service.create({ ...dto, interests: [] }, 'u1');

      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws 404 when the club does not exist or is not yours', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.remove('c1', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('deletes only your own club and returns it', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]);

      await expect(service.remove('c1', 'u1')).resolves.toEqual({ id: 'c1' });
      expect(firstCallValues()).toEqual(['u1', 'c1']);
    });
  });
  describe('caching', () => {
    it('keeps a separate cache entry for every user and every set of filters', async () => {
      prisma.$queryRaw.mockResolvedValue([]);

      await service.findAll({ language: 'English' } as ClubFiltersDto, 'u1');
      await service.findAll({ language: 'English' } as ClubFiltersDto, 'u2');
      await service.findAll({ language: 'German' } as ClubFiltersDto, 'u1');

      const keys = cache.remember.mock.calls.map(([, key]) => key);
      expect(new Set(keys).size).toBe(3);
    });

    it('invalidates the list after a club is created and after one is deleted', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]).mockResolvedValueOnce([{ id: 'c1' }]);
      await service.create({ title: 'Zebra', description: 'Talk', type: 'speaking', startsAt: '2099-12-20T12:00:00.000Z', durationMin: 60, seatsTotal: 6, language: 'English', place: 'Online', interests: [] } as CreateClubDto, 'u1');
      expect(cache.invalidate).toHaveBeenCalledWith('clubs');

      cache.invalidate.mockClear();
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]);
      await service.remove('c1', 'u1');
      expect(cache.invalidate).toHaveBeenCalledWith('clubs');
    });
  });
});
