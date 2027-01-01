import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { FindMembersHandler } from './find-members.handler.js';
import { FindMembersQuery } from './find-members.query.js';

describe('FindMembersHandler', () => {
  const prisma = { $queryRaw: vi.fn() };
  let handler: FindMembersHandler;

  beforeEach(() => {
    vi.resetAllMocks();
    handler = new FindMembersHandler(prisma as unknown as PrismaService);
  });

  it('throws 404 when the club does not exist', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([]);

    await expect(handler.execute(new FindMembersQuery('c1', 'u1'))).rejects.toThrow(NotFoundException);
  });

  it('throws 403 when the user is not the host, and does not read the members', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'someone-else' }]);

    await expect(handler.execute(new FindMembersQuery('c1', 'u1'))).rejects.toThrow(ForbiddenException);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('returns the members to the host', async () => {
    const members = [{ id: 'a1', name: 'Gina', city: 'Almaty' }];
    prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'u1' }]).mockResolvedValueOnce(members);

    await expect(handler.execute(new FindMembersQuery('c1', 'u1'))).resolves.toEqual(members);
  });
});
