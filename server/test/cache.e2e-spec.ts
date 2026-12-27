import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb, review } from './helpers.js';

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

  const list = async (token: string) =>
    (await request(app.getHttpServer()).get('/v1/clubs').set(authHeader(token)).expect(HttpStatus.OK)).body.items as {
      title: string; seatsTaken: number; myStatus: string; organizer: { name: string };
    }[];

  // Nobody invalidates the cache here, so an answer with the old title came from Redis.
  const changeBehindTheCache = () => app.get(PrismaService).$executeRaw`UPDATE "Club" SET title = 'Changed'`;

  it('shares the cached clubs between users, and asks the database only for myStatus', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    await createClub(app, host.token);
    const [first] = await list(host.token);
    await changeBehindTheCache();
    queries.mockClear();

    expect(await list(guest.token)).toEqual([{ ...first, myStatus: 'none' }]);
    expect(queries).toHaveBeenCalledTimes(1);
  });

  it('keeps the cached clubs when someone applies, because no seat is taken yet', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);
    await list(host.token);
    await changeBehindTheCache();
    await apply(app, guest.token, club.id).expect(HttpStatus.CREATED);

    expect((await list(guest.token))[0]).toMatchObject({ title: 'Zebra', myStatus: 'pending' });
  });

  it('shows every user their own myStatus', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    await createClub(app, host.token);

    expect((await list(host.token))[0].myStatus).toBe('host');
    expect((await list(guest.token))[0].myStatus).toBe('none');
  });

  it('shows a new club right away, though the empty list was cached', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    expect(await list(guest.token)).toHaveLength(0);

    await createClub(app, host.token);

    expect(await list(guest.token)).toHaveLength(1);
  });

  it('shows applying, approving and leaving right away', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);
    expect((await list(guest.token))[0].myStatus).toBe('none');

    const application = (await apply(app, guest.token, club.id)).body;
    expect((await list(guest.token))[0].myStatus).toBe('pending');

    await review(app, host.token, application.id, 'approved').expect(HttpStatus.OK);
    expect((await list(host.token))[0].seatsTaken).toBe(1);

    await request(app.getHttpServer()).delete(`/v1/clubs/${club.id}/participation`).set(authHeader(guest.token)).expect(HttpStatus.OK);
    expect((await list(host.token))[0].seatsTaken).toBe(0);
  });

  it('shows the new name of an organizer right away', async () => {
    const host = await registerUser(app, 'Old Name');
    const guest = await registerUser(app);
    await createClub(app, host.token);
    expect((await list(guest.token))[0].organizer.name).toBe('Old Name');

    await request(app.getHttpServer())
      .patch('/v1/me')
      .set(authHeader(host.token))
      .send({ name: 'New Name', email: host.email, city: 'Berlin', interests: ['English'] })
      .expect(HttpStatus.OK);

    expect((await list(guest.token))[0].organizer.name).toBe('New Name');
  });

  it('still lists and saves changes when Redis does not work', async () => {
    const original = process.env.REDIS_URL;
    process.env.REDIS_URL = 'redis://127.0.0.1:1'; // nothing listens here
    const brokenApp = await createTestApp();
    process.env.REDIS_URL = original;

    try {
      const host = await registerUser(brokenApp);
      await createClub(brokenApp, host.token); // a change must not fail because the cache cannot be invalidated

      const res = await request(brokenApp.getHttpServer()).get('/v1/clubs').set(authHeader(host.token)).expect(HttpStatus.OK);

      expect(res.body.items).toHaveLength(1);
    } finally {
      await brokenApp.get(PrismaService).$disconnect();
      await brokenApp.close();
    }
  });
});
