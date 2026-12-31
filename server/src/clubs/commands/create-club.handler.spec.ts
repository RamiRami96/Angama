import type { CacheService } from '../../cache/cache.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AlreadyHostingException, ClubInPastException } from '../clubs.errors.js';
import type { CreateClubDto } from '../dto/create-club.dto.js';
import { CreateClubCommand } from './create-club.command.js';
import { CreateClubHandler } from './create-club.handler.js';

describe('CreateClubHandler', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { invalidate: vi.fn() };
  let handler: CreateClubHandler;

  const dto = {
    title: 'Zebra',
    description: 'Practice together',
    type: 'speaking',
    startsAt: '2030-12-20T12:00:00.000Z',
    durationMin: 60,
    seatsTotal: 6,
    language: 'English',
    place: 'Online',
    interests: ['English', 'Debate'],
  } satisfies CreateClubDto;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    handler = new CreateClubHandler(prisma as unknown as PrismaService, cache as unknown as CacheService);
  });

  describe('execute', () => {
    it('throws 409 when the user already hosts a club and links no interests', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new CreateClubCommand('u1', dto))).rejects.toThrow('You already host a club');
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('refuses a start in the past and creates nothing', async () => {
      const startsAt = new Date(Date.now() - 1000).toISOString();

      await expect(handler.execute(new CreateClubCommand('u1', { ...dto, startsAt }))).rejects.toThrow(ClubInPastException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('inserts the club with the user as host and converts startsAt to a Date', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]);

      await handler.execute(new CreateClubCommand('u1', dto));

      const values = prisma.$queryRaw.mock.calls[0].slice(1);
      expect(values[0]).toBe('u1');
      expect(values[3]).toBe('Practice together');
      expect(values[4]).toEqual(new Date('2030-12-20T12:00:00.000Z'));
    });

    it('links the interests and returns only the id of the new club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]);

      await expect(handler.execute(new CreateClubCommand('u1', dto))).resolves.toBe('c1');
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('skips linking when there are no interests', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]);

      await handler.execute(new CreateClubCommand('u1', { ...dto, interests: [] }));

      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('invalidates the club list after the club is created', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]);

      await handler.execute(new CreateClubCommand('u1', dto));

      expect(cache.invalidate).toHaveBeenCalledWith('clubs');
    });

    it('leaves the club list alone when creating failed', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new CreateClubCommand('u1', dto))).rejects.toThrow(AlreadyHostingException);
      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });
});
