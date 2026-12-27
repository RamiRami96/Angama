import type { PrismaService } from '../prisma/prisma.service.js';
import { CleanupService } from './cleanup.service.js';

describe('CleanupService', () => {
  it('deletes old tokens, outbox rows, processed ids and notifications', async () => {
    const prisma = { $executeRaw: vi.fn().mockResolvedValue(0), $transaction: vi.fn() };

    await new CleanupService(prisma as unknown as PrismaService).run();

    const statements = prisma.$executeRaw.mock.calls.map(([sql]) => sql.join(''));
    const tables = statements.map((sql) => sql.match(/FROM "(\w+)"/)?.[1]).filter(Boolean);
    expect(tables).toEqual(['RefreshToken', 'EmailToken', 'Outbox', 'ProcessedMessage']);
    expect(statements).toContain('SELECT notification_partitions()');
    expect(prisma.$transaction).toHaveBeenCalledTimes(5);
  });
});
