import { INestApplication } from '@nestjs/common';
import { CleanupService } from '../src/jobs/cleanup.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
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

  it('deletes old rows, and keeps everything that is still needed', async () => {
    const utc = "(NOW() AT TIME ZONE 'UTC')";

    await prisma.$executeRawUnsafe(`DELETE FROM "Outbox"; DELETE FROM "ProcessedMessage"`);
    await prisma.$executeRawUnsafe(`
      INSERT INTO "Outbox" (id, queue, payload, "publishedAt") VALUES
        (gen_random_uuid(), 'telegram', '{}', ${utc} - INTERVAL '8 days'),
        (gen_random_uuid(), 'telegram', '{}', ${utc}),
        (gen_random_uuid(), 'telegram', '{}', NULL);
      INSERT INTO "ProcessedMessage" (id, "processedAt") VALUES ('old', ${utc} - INTERVAL '8 days'), ('new', ${utc});
    `);

    await new CleanupService(prisma).run();

    expect([await count('Outbox'), await count('ProcessedMessage')]).toEqual([2, 1]);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
    await prisma.$executeRaw`DELETE FROM "ProcessedMessage"`;
  });
});
