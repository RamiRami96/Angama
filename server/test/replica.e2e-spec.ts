import { HttpStatus, INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ReadService } from '../src/prisma/read.service.js';
import { ReplicaService } from '../src/prisma/replica.service.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb } from './helpers.js';

it('answers from the primary when the replica is down', async () => {
  vi.stubEnv('DATABASE_REPLICA_URL', 'postgresql://nobody@127.0.0.1:1/none'); // nothing listens here
  const app = await createTestApp();
  vi.unstubAllEnvs();

  try {
    await resetDb(app);
    const user = await registerUser(app);

    await request(app.getHttpServer()).get('/v1/clubs').set(authHeader(user.token)).expect(HttpStatus.OK);
  } finally {
    await closeTestApp(app);
  }
});

// Needs a streaming replica of the test server and a superuser on another port:
// TEST_REPLICA_URL=postgresql://localhost:5434/angama_test pnpm test:e2e test/replica
describe.skipIf(!process.env.TEST_REPLICA_URL)('Read replica (e2e)', () => {
  let app: INestApplication;
  let admin: Client;
  let onReplica: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.TEST_REPLICA_URL });
    await admin.connect();
    vi.stubEnv('DATABASE_REPLICA_URL', process.env.TEST_REPLICA_URL);
    app = await createTestApp();
    onReplica = vi.spyOn(app.get(ReplicaService), '$queryRaw');
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await closeTestApp(app);
    await admin.end();
  });
  beforeEach(() => resetDb(app));
  afterEach(() => admin.query('SELECT pg_wal_replay_resume()'));

  const get = (path: string, token: string) => request(app.getHttpServer()).get(`/v1${path}`).set(authHeader(token));
  const caughtUp = async () => {
    const [{ lsn }] = await app.get(PrismaService).$queryRaw<{ lsn: string }[]>`SELECT pg_current_wal_lsn()::text AS lsn`;
    await vi.waitFor(async () => expect((await admin.query('SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS ok', [lsn])).rows[0].ok).toBe(true), { timeout: 5000 });
    await app.get(ReadService).check();
  };

  it('reads clubs and notifications from the replica', async () => {
    const user = await registerUser(app);
    await caughtUp();
    await new Promise((resolve) => setTimeout(resolve, 5100)); // resetDb changed the club list

    for (const path of ['/clubs', '/me/notifications']) {
      onReplica.mockClear();
      await get(path, user.token).expect(HttpStatus.OK);
      expect(onReplica, path).toHaveBeenCalled();
    }
  });

  it('shows notifications as read right after the user reads them, while the replica stands still', async () => {
    const [host, guest] = [await registerUser(app), await registerUser(app)];
    const club = await createClub(app, host.token);
    await apply(app, guest.token, club.id).expect(HttpStatus.CREATED);
    await caughtUp();
    await admin.query('SELECT pg_wal_replay_pause()');

    await request(app.getHttpServer()).post('/v1/me/notifications/read').set(authHeader(host.token));

    expect((await get('/me/notifications', host.token)).body).toMatchObject({ unread: 0, items: [{ read: true }] });
  });

  it('does not let another user fill the shared club list with old data', async () => {
    const host = await registerUser(app);
    const reader = await registerUser(app);
    await caughtUp();
    await admin.query('SELECT pg_wal_replay_pause()');

    await createClub(app, host.token);

    expect((await get('/clubs', reader.token)).body.items).toHaveLength(1);
    expect((await get('/clubs', host.token)).body.items).toHaveLength(1);
  });
});
