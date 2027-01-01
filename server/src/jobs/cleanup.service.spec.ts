import type { PrismaService } from '../prisma/prisma.service.js';
import { CleanupService } from './cleanup.service.js';

describe('CleanupService', () => {
  it('deletes old outbox rows and processed ids', async () => {
    const prisma = { $executeRaw: vi.fn().mockResolvedValue(0), $transaction: vi.fn() };

    await new CleanupService(prisma as unknown as PrismaService).run();

    const statements = prisma.$executeRaw.mock.calls.map(([sql]) => sql.join(''));
    const tables = statements.map((sql) => sql.match(/FROM "(\w+)"/)?.[1]).filter(Boolean);
    expect(tables).toEqual(['Outbox', 'ProcessedMessage']);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });
});
