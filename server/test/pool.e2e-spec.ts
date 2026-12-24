import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { authHeader, closeTestApp, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Database pool and timeouts (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let user: Awaited<ReturnType<typeof registerUser>>;

  beforeAll(async () => {
    vi.stubEnv('DB_POOL_MAX', '2');
    vi.stubEnv('DB_STATEMENT_TIMEOUT_MS', '500');
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await closeTestApp(app);
    vi.unstubAllEnvs();
  });
  beforeEach(async () => {
    await resetDb(app);
    user = await registerUser(app);
  });

  const me = () => request(app.getHttpServer()).get('/v1/me').set(authHeader(user.token));

  // Runs the work while these transactions are open.
  const whileOpen = async <T>(count: number, work: () => Promise<T>) => {
    let finish = () => {};
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    let started = 0;
    const open = Array.from({ length: count }, () => prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR SHARE`;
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
    const res = await whileOpen(2, async () => me().then((answer) => answer));

    expect(res.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(res.headers['retry-after']).toBe('1');
    expect(res.body).toMatchObject({ message: 'The server is busy, try again', requestId: res.headers['x-request-id'] });
    await me().expect(HttpStatus.OK);
  });

  it('answers 503 when a transaction gets no connection in time', async () => {
    const res = await whileOpen(2, async () => request(app.getHttpServer()).patch('/v1/me').set(authHeader(user.token))
      .send({ name: 'New Name', email: user.email, city: '', interests: ['English'] }).then((answer) => answer));

    expect(res.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
  });

  it('stops a query that waits too long, and gives the connection back', async () => {
    const res = await whileOpen(1, async () => request(app.getHttpServer()).patch('/v1/me').set(authHeader(user.token))
      .send({ name: 'New Name', email: user.email, city: '', interests: ['English'] }).then((answer) => answer));

    expect(res.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect((await me().expect(HttpStatus.OK)).body.name).toBe('Test User');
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
