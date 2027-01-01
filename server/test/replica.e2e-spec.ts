import { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import { MeService } from '../src/me/me.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { ReadService } from '../src/prisma/read.service.js';
import { ReplicaService } from '../src/prisma/replica.service.js';
import { addClub, addUser, applyTo, findClubs } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

it('answers from the primary when the replica is down', async () => {
  vi.stubEnv('DATABASE_REPLICA_URL', 'postgresql://nobody@127.0.0.1:1/none'); // nothing listens here
  const app = await createTestApp();
  vi.unstubAllEnvs();

  try {
    await resetDb(app);
    const user = await addUser(app);
    await addClub(app, user);

    expect((await findClubs(app, user)).items).toHaveLength(1);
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

  const caughtUp = async () => {
    const [{ lsn }] = await app.get(PrismaService).$queryRaw<{ lsn: string }[]>`SELECT pg_current_wal_lsn()::text AS lsn`;
    await vi.waitFor(async () => expect((await admin.query('SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS ok', [lsn])).rows[0].ok).toBe(true), { timeout: 5000 });
    await app.get(ReadService).check();
  };

  it('reads clubs from the replica', async () => {
    const user = await addUser(app);
    await caughtUp();
    await new Promise((resolve) => setTimeout(resolve, 5100)); // resetDb changed the club list
    onReplica.mockClear();

    await findClubs(app, user);

    expect(onReplica).toHaveBeenCalled();
  });

  it('reads notifications from the replica', async () => {
    const user = await addUser(app);
    await caughtUp();
    onReplica.mockClear();

    await app.get(MeService).findNotifications(user);

    expect(onReplica).toHaveBeenCalled();
  });

  it('shows notifications as read right after the user reads them, while the replica stands still', async () => {
    const [host, guest] = [await addUser(app), await addUser(app)];
    await applyTo(app, guest, await addClub(app, host));
    await caughtUp();
    await admin.query('SELECT pg_wal_replay_pause()');

    await app.get(MeService).readNotifications(host);

    expect(await app.get(MeService).findNotifications(host)).toMatchObject({ unread: 0, items: [{ read: true }] });
  });

  it('does not let another user fill the shared club list with old data', async () => {
    const host = await addUser(app);
    const reader = await addUser(app);
    await caughtUp();
    await admin.query('SELECT pg_wal_replay_pause()');

    await addClub(app, host);

    expect((await findClubs(app, reader)).items).toHaveLength(1);
    expect((await findClubs(app, host)).items).toHaveLength(1);
  });
});
