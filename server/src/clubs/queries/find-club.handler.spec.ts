import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { FindClubHandler } from './find-club.handler.js';
import { FindClubQuery } from './find-club.query.js';

describe('FindClubHandler', () => {
  const prisma = { $queryRaw: vi.fn() };
  let handler: FindClubHandler;

  const firstCallValues = () => prisma.$queryRaw.mock.calls[0].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    handler = new FindClubHandler(prisma as unknown as PrismaService);
  });

  describe('execute', () => {
    it('throws 404 when the club does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(handler.execute(new FindClubQuery('nope', 'u1'))).rejects.toThrow(NotFoundException);
    });

    it('returns the club with the organizer nested', async () => {
      const club = { id: 'c1', myStatus: 'host', organizerId: 'h1', organizerName: 'Hosty' };
      prisma.$queryRaw.mockResolvedValueOnce([club]);

      await expect(handler.execute(new FindClubQuery('c1', 'u1'))).resolves.toEqual({
        id: 'c1',
        myStatus: 'host',
        organizer: { id: 'h1', name: 'Hosty' },
      });
      expect(firstCallValues()).toEqual(['u1', 'u1', 'c1']);
    });
  });
});
