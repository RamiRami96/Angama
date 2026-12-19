import { mkdir, writeFile } from 'fs/promises';
import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { MeService } from './me.service.js';
import type { CacheService } from '../cache/cache.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

vi.mock('fs/promises', () => ({ mkdir: vi.fn(), writeFile: vi.fn() }));

describe('MeService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { remember: vi.fn(), invalidate: vi.fn() };
  let service: MeService;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    cache.remember.mockImplementation((_group, _key, _ttl, load) => load());
    service = new MeService(prisma as unknown as PrismaService, cache as unknown as CacheService);
  });

  describe('findMe', () => {
    it('throws 401 when the user no longer exists', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.findMe('u1')).rejects.toThrow(UnauthorizedException);
    });

    it('returns the user', async () => {
      const me = { id: 'u1', role: 'organizer', hostedClubId: 'c1' };
      prisma.$queryRaw.mockResolvedValueOnce([me]);

      await expect(service.findMe('u1')).resolves.toEqual(me);
      expect(valuesOf(0)).toEqual(['u1']);
    });
  });

  describe('update', () => {
    const dto = { name: 'New Name', email: 'NEW@X.io', city: 'Almaty', interests: ['Debate', 'Mafia'] };

    it('throws 409 when another user has the email and changes nothing', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'u2' }]);

      await expect(service.update('u1', dto)).rejects.toThrow(ConflictException);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('checks the lowercase email against other users only', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'u1' }]);
      prisma.$executeRaw.mockResolvedValueOnce(1);

      await service.update('u1', dto);

      expect(valuesOf(0)).toEqual(['new@x.io', 'u1']);
    });

    it('throws 401 when the user row no longer exists', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);
      prisma.$executeRaw.mockResolvedValueOnce(0);

      await expect(service.update('u1', dto)).rejects.toThrow(UnauthorizedException);
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('updates the profile, replaces the interests and returns the fresh user', async () => {
      const me = { id: 'u1', name: 'New Name' };
      prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([me]);
      prisma.$executeRaw.mockResolvedValue(1);

      await expect(service.update('u1', dto)).resolves.toEqual(me);

      // UPDATE user, DELETE old interests, INSERT new interests
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(3);
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['New Name', 'new@x.io', 'Almaty', 'new@x.io', 'u1']);
      expect(prisma.$executeRaw.mock.calls[2].slice(1)).toEqual(['u1', ['Debate', 'Mafia']]);
    });
  });

  describe('findAllApplications', () => {
    it('returns an empty list when the user has no applications', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.findAllApplications('u1')).resolves.toEqual([]);
    });

    it('puts the club fields inside "club" and nests the organizer', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([
        {
          applicationId: 'a1',
          status: 'pending',
          message: 'hi',
          id: 'c1',
          title: 'Zebra',
          organizerId: 'h1',
          organizerName: 'Hosty',
          myStatus: 'pending',
        },
      ]);

      const result = await service.findAllApplications('u1');

      expect(result).toEqual([
        {
          id: 'a1',
          status: 'pending',
          message: 'hi',
          club: { id: 'c1', title: 'Zebra', myStatus: 'pending', organizer: { id: 'h1', name: 'Hosty' } },
        },
      ]);
    });
  });

  describe('findGoing', () => {
    // what the SQL returns (flat)
    const items = [{ id: 'c1', organizerId: 'h1', organizerName: 'Hosty' }];

    it('returns the first page with nextPage and the organizer nested', async () => {
      prisma.$queryRaw.mockResolvedValueOnce(items).mockResolvedValueOnce([{ total: 6n }]);

      const result = await service.findGoing('u1', undefined);

      expect(result).toEqual({
        items: [{ id: 'c1', organizer: { id: 'h1', name: 'Hosty' } }],
        nextPage: 2,
        total: 6,
      });
      expect(valuesOf(0)).toEqual(['u1', 5, 0]);
    });

    it('returns nextPage null on the last page and uses the right offset', async () => {
      prisma.$queryRaw.mockResolvedValueOnce(items).mockResolvedValueOnce([{ total: 6n }]);

      const result = await service.findGoing('u1', '2');

      expect(result.nextPage).toBeNull();
      expect(valuesOf(0)).toEqual(['u1', 5, 5]);
    });

    it('returns nextPage null when the total fits exactly on the page', async () => {
      prisma.$queryRaw.mockResolvedValueOnce(items).mockResolvedValueOnce([{ total: 5n }]);

      const result = await service.findGoing('u1', '1');

      expect(result.nextPage).toBeNull();
    });

    it.each(['abc', '0', '-3'])('falls back to page 1 for page=%s', async (page) => {
      prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ total: 0n }]);

      await service.findGoing('u1', page);

      expect(valuesOf(0)).toEqual(['u1', 5, 0]);
    });
  });

  describe('uploadAvatar', () => {
    const png = { buffer: Buffer.from('png-bytes'), mimetype: 'image/png', size: 9 };

    beforeEach(() => {
      vi.stubEnv('PUBLIC_URL', 'http://192.168.1.20:3000');
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('throws 400 when no file was sent', async () => {
      await expect(service.uploadAvatar('u1', undefined)).rejects.toThrow(BadRequestException);
      expect(writeFile).not.toHaveBeenCalled();
    });

    it.each(['text/plain', 'image/gif', 'application/pdf'])('throws 400 and saves nothing for %s', async (mimetype) => {
      await expect(service.uploadAvatar('u1', { ...png, mimetype })).rejects.toThrow(
        'Only JPEG, PNG or WebP photos are allowed',
      );
      expect(writeFile).not.toHaveBeenCalled();
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it.each([
      ['image/jpeg', 'jpg'],
      ['image/png', 'png'],
      ['image/webp', 'webp'],
    ])('saves %s as .%s inside the uploads folder', async (mimetype, extension) => {
      prisma.$executeRaw.mockResolvedValueOnce(1);
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'u1' }]);

      await service.uploadAvatar('u1', { ...png, mimetype });

      expect(mkdir).toHaveBeenCalledWith(expect.stringMatching(/uploads$/), { recursive: true });
      expect(writeFile).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`uploads/[0-9a-f-]{36}\\.${extension}$`)),
        png.buffer,
      );
    });

    it('stores the public url for this user and returns the fresh profile', async () => {
      const me = { id: 'u1', avatarUrl: 'will-be-from-db' };
      prisma.$executeRaw.mockResolvedValueOnce(1);
      prisma.$queryRaw.mockResolvedValueOnce([me]);

      await expect(service.uploadAvatar('u1', png)).resolves.toEqual(me);

      const [url, userId] = prisma.$executeRaw.mock.calls[0].slice(1);
      expect(url).toMatch(/^http:\/\/192\.168\.1\.20:3000\/uploads\/[0-9a-f-]{36}\.png$/);
      expect(userId).toBe('u1');
    });

    it('uses a new random file name for every upload', async () => {
      prisma.$executeRaw.mockResolvedValue(1);
      prisma.$queryRaw.mockResolvedValue([{ id: 'u1' }]);

      await service.uploadAvatar('u1', png);
      await service.uploadAvatar('u1', png);

      const [first, second] = prisma.$executeRaw.mock.calls.map((call) => call[1]);
      expect(first).not.toBe(second);
    });

    it('throws 401 when the user no longer exists', async () => {
      prisma.$executeRaw.mockResolvedValueOnce(0);

      await expect(service.uploadAvatar('u1', png)).rejects.toThrow(UnauthorizedException);
    });
  });
});
