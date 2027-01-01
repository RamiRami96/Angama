import { INestApplication } from '@nestjs/common';
import { CleanupService } from '../src/jobs/cleanup.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { addUser } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Cleanup job (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const count = async (table: string) => {
    const [{ n }] = await prisma.$queryRawUnsafe<{ n: number }[]>(`SELECT COUNT(*)::int AS n FROM "${table}"`);
    return n;
  };

  it('deletes expired tokens and old rows, and keeps everything that is still needed', async () => {
    const userId = await addUser(app);
    const utc = "(NOW() AT TIME ZONE 'UTC')";

    await prisma.$executeRawUnsafe(`DELETE FROM "RefreshToken"; DELETE FROM "EmailToken"; DELETE FROM "Outbox"; DELETE FROM "ProcessedMessage"`);
    await prisma.$executeRawUnsafe(`
      INSERT INTO "RefreshToken" (id, "userId", "tokenHash", "expiresAt") VALUES
        (gen_random_uuid(), '${userId}', 'old', ${utc} - INTERVAL '1 day'),
        (gen_random_uuid(), '${userId}', 'live', ${utc} + INTERVAL '1 day');
      INSERT INTO "EmailToken" (id, "userId", type, "tokenHash", "expiresAt") VALUES
        (gen_random_uuid(), '${userId}', 'verify_email', 'old', ${utc} - INTERVAL '1 hour'),
        (gen_random_uuid(), '${userId}', 'verify_email', 'live', ${utc} + INTERVAL '1 hour');
      INSERT INTO "Outbox" (id, queue, payload, "publishedAt") VALUES
        (gen_random_uuid(), 'mail', '{}', ${utc} - INTERVAL '8 days'),
        (gen_random_uuid(), 'mail', '{}', ${utc}),
        (gen_random_uuid(), 'mail', '{}', NULL);
      INSERT INTO "ProcessedMessage" (id, "processedAt") VALUES ('old', ${utc} - INTERVAL '8 days'), ('new', ${utc});
      INSERT INTO "Notification" (id, "userId", type, data, "createdAt") VALUES
        ('old', '${userId}', 'x', '{}', ${utc} - INTERVAL '91 days'),
        ('kept', '${userId}', 'x', '{}', ${utc} - INTERVAL '89 days');
    `);

    await new CleanupService(prisma).run();

    expect([await count('RefreshToken'), await count('EmailToken'), await count('Outbox'), await count('ProcessedMessage')]).toEqual([1, 1, 2, 1]);
    expect(await prisma.$queryRaw`SELECT id FROM "Notification"`).toEqual([{ id: 'kept' }]);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
    await prisma.$executeRaw`DELETE FROM "ProcessedMessage"`;
  });
});
