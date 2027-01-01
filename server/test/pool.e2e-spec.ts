import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { MeService } from '../src/me/me.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { isUnavailable } from '../src/prisma/unavailable.js';
import { addUser } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Database pool and timeouts (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let me: MeService;
  let userId: string;

  beforeAll(async () => {
    vi.stubEnv('DB_POOL_MAX', '2');
    vi.stubEnv('DB_STATEMENT_TIMEOUT_MS', '500');
    app = await createTestApp();
    prisma = app.get(PrismaService);
    me = app.get(MeService);
  });
  afterAll(async () => {
    await closeTestApp(app);
    vi.unstubAllEnvs();
  });
  beforeEach(async () => {
    await resetDb(app);
    userId = await addUser(app);
  });

  const ready = () => request(app.getHttpServer()).get('/ready');
  const errorOf = (work: Promise<unknown>) => work.then(() => undefined, (error: unknown) => error);

  // Runs the work while these transactions are open.
  const whileOpen = async <T>(count: number, work: () => Promise<T>) => {
    let finish = () => {};
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    let started = 0;
    const open = Array.from({ length: count }, () => prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR SHARE`;
      started++;
      await finished;
    }, { timeout: 10_000 }));

    await vi.waitFor(() => expect(started).toBe(count));

    try {
      return await work();
    } finally {
      finish();
      await Promise.all(open);
    }
  };

  it('answers 503 when no connection gets free in time, and works again after that', async () => {
    const res = await whileOpen(2, async () => ready().then((answer) => answer));

    expect(res.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(res.headers['retry-after']).toBe('1');
    expect(res.body).toMatchObject({ message: 'The server is busy, try again', requestId: res.headers['x-request-id'] });
    await ready().expect(HttpStatus.OK);
  });

  it('knows that it is only busy when a transaction gets no connection in time', async () => {
    const error = await whileOpen(2, () => errorOf(me.updateInterests(userId, [1])));

    expect(isUnavailable(error)).toBe(true);
  });

  it('stops a query that waits too long, and gives the connection back', async () => {
    const error = await whileOpen(1, () => errorOf(me.updateName(userId, 'New Name')));

    expect(isUnavailable(error)).toBe(true);
    expect((await me.findMe(userId)).name).toBe('Test User');
    expect(prisma.pool.waitingCount).toBe(0);
  });

  it('sets every limit on the connection', async () => {
    const rows = await prisma.$queryRaw<{ name: string; setting: string }[]>`
      SELECT name, setting FROM pg_settings
      WHERE name IN ('TimeZone', 'statement_timeout', 'lock_timeout', 'idle_in_transaction_session_timeout')
    `;

    expect(Object.fromEntries(rows.map((row) => [row.name, row.setting]))).toEqual({
      TimeZone: 'UTC', statement_timeout: '500', lock_timeout: '3000', idle_in_transaction_session_timeout: '10000',
    });
  });
});
