import { UnauthorizedException } from '@nestjs/common';
import type { CommandBus } from '@nestjs/cqrs';
import { LeaveClubCommand } from '../applications/commands/leave-club.command.js';
import { DeleteClubCommand } from '../clubs/commands/delete-club.command.js';
import { MeService } from './me.service.js';
import type { CacheService } from '../cache/cache.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('MeService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  const cache = { remember: vi.fn(), invalidate: vi.fn() };
  const commands = { execute: vi.fn() };
  let service: MeService;

  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    cache.remember.mockImplementation((_group, _key, _ttl, load) => load());
    service = new MeService(
      prisma as unknown as PrismaService,
      cache as unknown as CacheService,
      commands as unknown as CommandBus,
    );
  });

  describe('findMe', () => {
    it('throws 401 when the user no longer exists', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.findMe('u1')).rejects.toThrow(UnauthorizedException);
    });

    it('returns the user', async () => {
      const me = { id: 'u1', hostedClubId: 'c1' };
      prisma.$queryRaw.mockResolvedValueOnce([me]);

      await expect(service.findMe('u1')).resolves.toEqual(me);
      expect(valuesOf(0)).toEqual(['u1']);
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

  describe('delete', () => {
    it('deletes the user and refreshes the club list', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'u1' }]);

      await service.delete('u1');

      expect(valuesOf(2)).toEqual(['u1']);
      expect(cache.invalidate).toHaveBeenCalled();
    });

    it('deletes the hosted club with its own command, so the members are told', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'c1' }]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'u1' }]);
      commands.execute.mockResolvedValueOnce({ id: 'c1' });

      await service.delete('u1');

      expect(commands.execute).toHaveBeenCalledWith(new DeleteClubCommand('c1', 'u1'));
    });

    it('leaves the clubs with their own command, so the hosts are told', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ clubId: 'c2' }]).mockResolvedValueOnce([{ id: 'u1' }]);
      commands.execute.mockResolvedValueOnce({ id: 'a1' });

      await service.delete('u1');

      expect(commands.execute.mock.calls).toEqual([[new LeaveClubCommand('c2', 'u1')]]);
    });

    it('throws 401 when the user does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);

      await expect(service.delete('u1')).rejects.toThrow(UnauthorizedException);
      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });
});
