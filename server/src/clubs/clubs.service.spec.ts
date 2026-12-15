import { ConflictException, NotFoundException } from '@nestjs/common';
import { ClubsService } from './clubs.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { ClubFiltersDto } from './dto/club-filters.dto.js';
import type { CreateClubDto } from './dto/create-club.dto.js';

describe('ClubsService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  let service: ClubsService;

  // values passed into the first $queryRaw call (the first argument is the SQL text)
  const firstCallValues = () => prisma.$queryRaw.mock.calls[0].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    service = new ClubsService(prisma as unknown as PrismaService);
  });

  describe('findAll', () => {
    it('returns the rows from the database', async () => {
      const rows = [{ id: 'c1' }, { id: 'c2' }];
      prisma.$queryRaw.mockResolvedValueOnce(rows);

      await expect(service.findAll({} as ClubFiltersDto, 'u1')).resolves.toEqual(rows);
    });

    it('sends the user id for myStatus', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll({} as ClubFiltersDto, 'u1');

      expect(firstCallValues()).toContain('u1');
    });

    it('passes empty filters as null so COALESCE ignores them', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll({} as ClubFiltersDto, 'u1');

      expect(firstCallValues()).toEqual(['u1', 'u1', null, null, null, '%%', false]);
    });

    it('passes the filters through', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.findAll(
        { type: 'game', language: 'German', date: '2026-12-20', freeSeats: 'true' },
        'u1',
      );

      expect(firstCallValues()).toEqual(['u1', 'u1', 'game', 'German', '2026-12-20', '%%', true]);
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

    it('returns the club', async () => {
      const club = { id: 'c1', myStatus: 'host' };
      prisma.$queryRaw.mockResolvedValueOnce([club]);

      await expect(service.findOne('c1', 'u1')).resolves.toEqual(club);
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
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]);

      await service.create(dto, 'u1');

      const values = firstCallValues();
      expect(values[0]).toBe('u1');
      expect(values[3]).toBe('Talk');
      expect(values[4]).toEqual(new Date('2026-12-20T12:00:00.000Z'));
    });

    it('links the interests and returns the new club', async () => {
      const club = { id: 'c1', title: 'Zebra' };
      prisma.$queryRaw.mockResolvedValueOnce([club]);

      await expect(service.create(dto, 'u1')).resolves.toEqual(club);
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('skips linking when there are no interests', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]);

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
});
