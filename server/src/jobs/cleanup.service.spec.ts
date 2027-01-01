import { catchSentryEvents, stopSentry } from '../../test/fake-sentry.js';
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

  it('tells Sentry when it fails, and still fails, so that the scheduler logs it', async () => {
    const events = catchSentryEvents();
    const prisma = { $executeRaw: vi.fn(), $transaction: vi.fn().mockRejectedValue(new Error('no database')) };

    await expect(new CleanupService(prisma as unknown as PrismaService).run()).rejects.toThrow('no database');

    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0]).toMatchObject({ tags: { job: 'cleanup' }, exception: { values: [{ value: 'no database' }] } });
    await stopSentry();
  });
});
