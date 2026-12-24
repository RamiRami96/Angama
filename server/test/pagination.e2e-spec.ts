import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb, review } from './helpers.js';

type Page = { items: { id: string }[]; nextCursor: string | null; total?: number };

describe('Keyset pagination (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const get = async (token: string, path: string, cursor?: string | null) =>
    (await request(app.getHttpServer()).get(path).query(cursor ? { cursor } : {}).set(authHeader(token)).expect(HttpStatus.OK)).body as Page;

  const readAll = async (token: string, path: string) => {
    const pages = [await get(token, path)];
    while (pages[pages.length - 1].nextCursor) pages.push(await get(token, path, pages[pages.length - 1].nextCursor));
    return pages.map((page) => page.items.map((item) => item.id));
  };

  const addUsers = (count: number) => prisma.$executeRaw`
    INSERT INTO "User" (id, name, email, "passwordHash")
    SELECT 'user-' || n, 'User ' || n, 'user-' || n || '@test.dev', 'x' FROM generate_series(1, ${count}::int) n
  `;

  // Two clubs share every start time, so the id has to decide their order.
  const addClubs = (count: number, firstDay: string) => prisma.$executeRaw`
    INSERT INTO "Club" (id, "hostId", type, title, description, "startsAt", "durationMin", place, language, "seatsTotal")
    SELECT 'club-' || lpad(n::text, 2, '0'), 'user-' || n, 'game', 'Club ' || n, 'Play', ${firstDay}::timestamp + (n + 1) / 2 * INTERVAL '1 day', 60, 'Online', 'English', 5
    FROM generate_series(1, ${count}::int) n
  `;

  const clubIds = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `club-${String(from + i).padStart(2, '0')}`);

  it('reads the club list page by page, with every club exactly once', async () => {
    const { token } = await registerUser(app);
    await addUsers(41);
    await addClubs(41, '2030-01-01');

    expect(await readAll(token, '/v1/clubs')).toEqual([clubIds(1, 20), clubIds(21, 40), clubIds(41, 41)]);
  });

  it('keeps the filters on the next page', async () => {
    const { token } = await registerUser(app);
    await addUsers(30);
    await addClubs(30, '2030-01-01');
    await prisma.$executeRaw`UPDATE "Club" SET language = 'German' WHERE id > 'club-25'`;

    expect(await readAll(token, '/v1/clubs?language=English')).toEqual([clubIds(1, 20), clubIds(21, 25)]);
    expect(await readAll(token, '/v1/clubs?type=game&language=English&search=club')).toEqual([clubIds(1, 20), clubIds(21, 25)]);
    expect(await readAll(token, '/v1/clubs?type=speaking')).toEqual([[]]);
  });

  it('does not list clubs that have already started', async () => {
    const { token } = await registerUser(app);
    await addUsers(2);
    await addClubs(2, '2020-01-01');

    expect(await get(token, '/v1/clubs')).toEqual({ items: [], nextCursor: null });
  });

  it('counts the seats and hides full clubs with freeSeats', async () => {
    const { token } = await registerUser(app);
    await addUsers(5);
    await addClubs(2, '2030-01-01');
    await prisma.$executeRaw`UPDATE "Club" SET "seatsTotal" = 2`;
    await prisma.$executeRaw`
      INSERT INTO "Application" (id, "userId", "clubId", message, status) VALUES
      ('a1', 'user-3', 'club-01', 'hi', 'approved'), ('a2', 'user-4', 'club-01', 'hi', 'approved'), ('a3', 'user-5', 'club-02', 'hi', 'pending')
    `;

    expect((await get(token, '/v1/clubs')).items).toMatchObject([{ seatsTaken: 2 }, { seatsTaken: 0 }]);
    expect((await get(token, '/v1/clubs?freeSeats=true')).items).toMatchObject([{ id: 'club-02' }]);
  });

  it('does not skip a request when the first page was reviewed before the second was opened', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token, { seatsTotal: 10 });
    await addUsers(7);
    // The same time for everyone: the hardest case for the order.
    await prisma.$executeRaw`
      INSERT INTO "Application" (id, "userId", "clubId", message, "appliedAt")
      SELECT 'request-' || n, 'user-' || n, ${club.id}, 'hi', '2026-01-01' FROM generate_series(1, 7) n
    `;
    const path = `/v1/clubs/${club.id}/requests`;

    const first = await get(host.token, path);
    expect(first).toMatchObject({ total: 7, items: [1, 2, 3, 4, 5].map((n) => ({ id: `request-${n}` })) });
    expect(first.items[0]).not.toHaveProperty('createdAt');

    for (const { id } of first.items.slice(0, 2)) await review(app, host.token, id, 'approved').expect(HttpStatus.OK);

    const second = await get(host.token, path, first.nextCursor);
    expect(second).toMatchObject({ total: 5, nextCursor: null });
    expect(second.items.map((item) => item.id)).toEqual(['request-6', 'request-7']);
  });

  it('reads the clubs you go to page by page', async () => {
    const { token, id } = await registerUser(app);
    await addUsers(7);
    await addClubs(7, '2030-01-01');
    await prisma.$executeRaw`
      INSERT INTO "Application" (id, "userId", "clubId", message, status)
      SELECT gen_random_uuid(), ${id}, id, 'hi', 'approved' FROM "Club"
    `;

    expect(await readAll(token, '/v1/me/going')).toEqual([clubIds(1, 5), clubIds(6, 7)]);
  });

  it('answers 400 to a cursor it did not make', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token);

    for (const path of ['/v1/clubs', '/v1/me/going', `/v1/clubs/${club.id}/requests`]) {
      await request(app.getHttpServer()).get(path).query({ cursor: 'abc' }).set(authHeader(host.token)).expect(HttpStatus.BAD_REQUEST);
    }
  });
});
