import type { PrismaService } from '../prisma/prisma.service.js';
import { CleanupService } from './cleanup.service.js';

describe('CleanupService', () => {
  it('deletes old tokens, outbox rows, processed ids and notifications', async () => {
    const prisma = { $executeRaw: vi.fn().mockResolvedValue(0), $transaction: vi.fn() };

    await new CleanupService(prisma as unknown as PrismaService).run();

    const tables = prisma.$executeRaw.mock.calls.map(([sql]) => sql.join('').match(/FROM "(\w+)"/)?.[1]).filter(Boolean);
    expect(tables).toEqual(['RefreshToken', 'EmailToken', 'Outbox', 'ProcessedMessage', 'Notification']);
    expect(prisma.$transaction).toHaveBeenCalledTimes(5);
  });
});
