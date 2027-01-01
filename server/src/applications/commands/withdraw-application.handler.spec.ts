import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { WithdrawApplicationCommand } from './withdraw-application.command.js';
import { WithdrawApplicationHandler } from './withdraw-application.handler.js';

describe('WithdrawApplicationHandler', () => {
  const prisma = { $executeRaw: vi.fn() };
  let handler: WithdrawApplicationHandler;

  beforeEach(() => {
    vi.resetAllMocks();
    handler = new WithdrawApplicationHandler(prisma as unknown as PrismaService);
  });

  describe('execute', () => {
    it('throws 404 when nothing was deleted (not yours, not pending or unknown)', async () => {
      prisma.$executeRaw.mockResolvedValueOnce(0);

      await expect(handler.execute(new WithdrawApplicationCommand('a1', 'u1'))).rejects.toThrow(NotFoundException);
    });

    it('deletes only your own application', async () => {
      prisma.$executeRaw.mockResolvedValueOnce(1);

      await handler.execute(new WithdrawApplicationCommand('a1', 'u1'));

      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['a1', 'u1']);
    });
  });
});
