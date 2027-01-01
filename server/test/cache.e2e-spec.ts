import { INestApplication } from '@nestjs/common';
import { MeService } from '../src/me/me.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { addClub, addUser, answer, applyTo, findClubs, leave } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Club list cache (e2e)', () => {
  let app: INestApplication;
  let queries: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    app = await createTestApp();
    queries = vi.spyOn(app.get(PrismaService), '$queryRaw');
  });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);
    queries.mockClear();
  });

  const list = async (userId: string) => (await findClubs(app, userId)).items;

  // Nobody invalidates the cache here, so an answer with the old title came from Redis.
  const changeBehindTheCache = () => app.get(PrismaService).$executeRaw`UPDATE "Club" SET title = 'Changed'`;

  it('shares the cached clubs between users, and asks the database only for myStatus', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    await addClub(app, host);
    const [first] = await list(host);
    await changeBehindTheCache();
    queries.mockClear();

    // Redis keeps JSON, so the dates of a cached club are text.
    expect(await list(guest)).toEqual([{ ...first, startsAt: new Date(first.startsAt).toISOString(), myStatus: 'none' }]);
    expect(queries).toHaveBeenCalledTimes(1);
  });

  it('keeps the cached clubs when someone applies, because no seat is taken yet', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, host);
    await list(host);
    await changeBehindTheCache();
    await applyTo(app, guest, club);

    expect((await list(guest))[0]).toMatchObject({ title: 'Zebra', myStatus: 'pending' });
  });

  it('shows every user their own myStatus', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    await addClub(app, host);

    expect((await list(host))[0].myStatus).toBe('host');
    expect((await list(guest))[0].myStatus).toBe('none');
  });

  it('shows a new club right away, though the empty list was cached', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    expect(await list(guest)).toHaveLength(0);

    await addClub(app, host);

    expect(await list(guest)).toHaveLength(1);
  });

  it('shows applying, approving and leaving right away', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, host);
    expect((await list(guest))[0].myStatus).toBe('none');

    const application = await applyTo(app, guest, club);
    expect((await list(guest))[0].myStatus).toBe('pending');

    await answer(app, host, application.id, 'approved');
    expect((await list(host))[0].seatsTaken).toBe(1);

    await leave(app, guest, club);
    expect((await list(host))[0].seatsTaken).toBe(0);
  });

  it('shows the new name of an organizer right away', async () => {
    const host = await addUser(app, 'Old Name');
    const guest = await addUser(app);
    await addClub(app, host);
    expect((await list(guest))[0].organizer.name).toBe('Old Name');

    await app.get(MeService).updateName(host, 'New Name');

    expect((await list(guest))[0].organizer.name).toBe('New Name');
  });

  it('still lists and saves changes when Redis does not work', async () => {
    const original = process.env.REDIS_URL;
    process.env.REDIS_URL = 'redis://127.0.0.1:1'; // nothing listens here
    const brokenApp = await createTestApp();
    process.env.REDIS_URL = original;

    try {
      const host = await addUser(brokenApp);
      await addClub(brokenApp, host); // a change must not fail because the cache cannot be invalidated

      expect((await findClubs(brokenApp, host)).items).toHaveLength(1);
    } finally {
      await closeTestApp(brokenApp);
    }
  });
});
