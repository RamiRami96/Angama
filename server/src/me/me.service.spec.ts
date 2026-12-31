import { encodeCursor } from '../common/cursor.js';
import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { CommandBus } from '@nestjs/cqrs';
import bcrypt from 'bcrypt';
import { DeleteClubCommand } from '../clubs/commands/delete-club.command.js';
import { MeService } from './me.service.js';
import type { CacheService } from '../cache/cache.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { ReadService } from '../prisma/read.service.js';
import type { StorageService } from '../storage/storage.service.js';

describe('MeService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { remember: vi.fn(), invalidate: vi.fn(), markChanged: vi.fn() };
  const reads = { read: vi.fn() };
  const storage = { upload: vi.fn(), remove: vi.fn() };
  const commands = { execute: vi.fn() };
  let service: MeService;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    reads.read.mockImplementation((_key, work) => work(prisma));
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    cache.remember.mockImplementation((_group, _key, _ttl, load) => load());
    service = new MeService(
      prisma as unknown as PrismaService,
      cache as unknown as CacheService,
      storage as unknown as StorageService,
      reads as unknown as ReadService,
      commands as unknown as CommandBus,
    );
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

    it('stops and passes the database error on when the email is taken', async () => {
      const taken = new Error('duplicate key');
      prisma.$executeRaw.mockRejectedValueOnce(taken);

      await expect(service.update('u1', dto)).rejects.toBe(taken);
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(cache.invalidate).not.toHaveBeenCalled();
    });

    it('throws 401 when the user row no longer exists', async () => {
      prisma.$executeRaw.mockResolvedValueOnce(0);

      await expect(service.update('u1', dto)).rejects.toThrow(UnauthorizedException);
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    });

    it('updates the profile, replaces the interests and returns the fresh user', async () => {
      const me = { id: 'u1', name: 'New Name' };
      prisma.$queryRaw.mockResolvedValueOnce([me]);
      prisma.$executeRaw.mockResolvedValue(1);

      await expect(service.update('u1', dto)).resolves.toEqual(me);

      // UPDATE user, DELETE old interests, INSERT new interests
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(3);
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['u1', 'new@x.io', 'New Name', 'new@x.io', 'Almaty', 'new@x.io', 'u1']);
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
    const startsAt = new Date('2030-01-15T18:00:00.000Z');
    const row = { id: 'c1', startsAt, organizerId: 'h1', organizerName: 'Hosty' };

    it('nests the organizer, and has no cursor when everything fits on one page', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([row]).mockResolvedValueOnce([{ total: 1n }]);

      await expect(service.findGoing('u1', undefined)).resolves.toEqual({
        items: [{ id: 'c1', startsAt, organizer: { id: 'h1', name: 'Hosty' } }],
        nextCursor: null,
        total: 1,
      });
      expect(valuesOf(0)).toEqual(['u1', null, null, null, 6]);
    });

    it('asks for one row more, hides it and points at the last club shown', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([1, 2, 3, 4, 5, 6].map((n) => ({ ...row, id: `c${n}` }))).mockResolvedValueOnce([{ total: 6n }]);

      const result = await service.findGoing('u1', undefined);

      expect(result.items).toHaveLength(5);
      expect(result.nextCursor).toBe(encodeCursor(startsAt, 'c5'));
    });

    it('continues after the cursor', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ total: 6n }]);

      await service.findGoing('u1', encodeCursor(startsAt, 'c5'));

      expect(valuesOf(0)).toEqual(['u1', startsAt.toISOString(), startsAt.toISOString(), 'c5', 6]);
    });
  });

  describe('remove', () => {
    const hash = bcrypt.hashSync('password123', 4);

    it('deletes the user, refreshes the club list and deletes the photo', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ passwordHash: hash }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ avatarUrl: 'https://files.test/avatars/me.png' }]);
      storage.remove.mockResolvedValue(undefined);

      await service.remove('u1', 'password123');

      expect(valuesOf(2)).toEqual(['u1']);
      expect(cache.invalidate).toHaveBeenCalled();
      expect(storage.remove).toHaveBeenCalledWith('https://files.test/avatars/me.png');
    });

    it('skips the storage when there is no photo, and still succeeds when it cannot be deleted', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ passwordHash: hash }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ avatarUrl: null }]);
      await service.remove('u1', 'password123');
      expect(storage.remove).not.toHaveBeenCalled();

      prisma.$queryRaw.mockReset().mockResolvedValueOnce([{ passwordHash: hash }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ avatarUrl: 'https://files.test/avatars/me.png' }]);
      storage.remove.mockRejectedValueOnce(new Error('S3 is down'));
      await expect(service.remove('u1', 'password123')).resolves.toBeUndefined();
    });

    it('deletes the hosted club with its own command, so the members are told', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ passwordHash: hash }]).mockResolvedValueOnce([{ id: 'c1' }]).mockResolvedValueOnce([{ avatarUrl: null }]);
      commands.execute.mockResolvedValueOnce({ id: 'c1' });

      await service.remove('u1', 'password123');

      expect(commands.execute).toHaveBeenCalledWith(new DeleteClubCommand('c1', 'u1'));
    });

    it('throws 403 and deletes nothing for a wrong password', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ passwordHash: hash }]);

      await expect(service.remove('u1', 'wrong-password')).rejects.toThrow(ForbiddenException);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(cache.invalidate).not.toHaveBeenCalled();
    });

    it('throws 401 when the user does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.remove('u1', 'password123')).rejects.toThrow(UnauthorizedException);
      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });

  describe('uploadAvatar', () => {
    const png = { buffer: Buffer.from('png-bytes'), mimetype: 'image/png', size: 9 };

    beforeEach(() => {
      storage.upload.mockImplementation(async (key: string) => `https://files.test/${key}`);
    });

    it('throws 400 when no file was sent', async () => {
      await expect(service.uploadAvatar('u1', undefined)).rejects.toThrow(BadRequestException);
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it.each(['text/plain', 'image/gif', 'application/pdf'])('throws 400 and saves nothing for %s', async (mimetype) => {
      await expect(service.uploadAvatar('u1', { ...png, mimetype })).rejects.toThrow(
        'Only JPEG, PNG or WebP photos are allowed',
      );
      expect(storage.upload).not.toHaveBeenCalled();
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it.each([
      ['image/jpeg', 'jpg'],
      ['image/png', 'png'],
      ['image/webp', 'webp'],
    ])('uploads %s as avatars/<uuid>.%s with its content type', async (mimetype, extension) => {
      prisma.$queryRaw.mockResolvedValueOnce([{ previous: null }]).mockResolvedValueOnce([{ id: 'u1' }]);

      await service.uploadAvatar('u1', { ...png, mimetype });

      expect(storage.upload).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`^avatars/[0-9a-f-]{36}\\.${extension}$`)),
        png.buffer,
        mimetype,
      );
    });

    it('stores the address from the storage for this user and returns the fresh profile', async () => {
      const me = { id: 'u1', avatarUrl: 'will-be-from-db' };
      prisma.$queryRaw.mockResolvedValueOnce([{ previous: null }]).mockResolvedValueOnce([me]);

      await expect(service.uploadAvatar('u1', png)).resolves.toEqual(me);

      const [url, userId] = prisma.$queryRaw.mock.calls[0].slice(1);
      expect(url).toMatch(/^https:\/\/files\.test\/avatars\/[0-9a-f-]{36}\.png$/);
      expect(userId).toBe('u1');
      expect(storage.remove).not.toHaveBeenCalled();
    });

    it('deletes the old picture after the new one is saved', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ previous: 'https://files.test/avatars/old.png' }]).mockResolvedValueOnce([{ id: 'u1' }]);
      storage.remove.mockResolvedValue(undefined);

      await service.uploadAvatar('u1', png);

      expect(storage.remove).toHaveBeenCalledWith('https://files.test/avatars/old.png');
    });

    it('still succeeds when the old picture cannot be deleted', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ previous: 'https://files.test/avatars/old.png' }]).mockResolvedValueOnce([{ id: 'u1' }]);
      storage.remove.mockRejectedValueOnce(new Error('S3 is down'));

      await expect(service.uploadAvatar('u1', png)).resolves.toEqual({ id: 'u1' });
    });

    it('does not touch the profile when the upload fails', async () => {
      storage.upload.mockRejectedValueOnce(new Error('S3 is down'));

      await expect(service.uploadAvatar('u1', png)).rejects.toThrow('S3 is down');
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('throws 401 when the user no longer exists', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.uploadAvatar('u1', png)).rejects.toThrow(UnauthorizedException);
    });
  });
});
