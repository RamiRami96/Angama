import { BadRequestException, INestApplication } from '@nestjs/common';
import type { ClubFiltersDto } from '../src/clubs/dto/club-filters.dto.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { addClub, addUser, answer, findClubs, findRequests } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Keyset pagination (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let user: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);
    user = await addUser(app);
  });

  // The ids of every page, from the first to the last.
  const readAll = async (filters: Omit<ClubFiltersDto, 'cursor'> = {}) => {
    const pages: string[][] = [];
    let cursor: string | undefined;

    do {
      const { items, nextCursor } = await findClubs(app, user, { ...filters, cursor });
      pages.push(items.map((item) => item.id));
      cursor = nextCursor ?? undefined;
    } while (cursor);

    return pages;
  };

  const addUsers = (count: number) => prisma.$executeRaw`
    INSERT INTO "User" (id, name) SELECT 'user-' || n, 'User ' || n FROM generate_series(1, ${count}::int) n
  `;

  // Two clubs share every start time, also the last of a page and the first of the next, so the id has to decide their order.
  const addClubs = (count: number, firstDay: string) => prisma.$executeRaw`
    INSERT INTO "Club" (id, "hostId", type, title, description, "startsAt", "durationMin", place, language, "seatsTotal")
    SELECT 'club-' || lpad(n::text, 2, '0'), 'user-' || n, 'game', 'Club ' || n, 'Play', ${firstDay}::timestamp + n / 2 * INTERVAL '1 day', 60, 'Online', 'English', 5
    FROM generate_series(1, ${count}::int) n
  `;

  const clubIds = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `club-${String(from + i).padStart(2, '0')}`);

  it('reads the club list page by page, with every club exactly once', async () => {
    await addUsers(41);
    await addClubs(41, '2030-01-01');

    expect(await readAll()).toEqual([clubIds(1, 20), clubIds(21, 40), clubIds(41, 41)]);
  });

  it('keeps the filters on the next page', async () => {
    await addUsers(30);
    await addClubs(30, '2030-01-01');
    await prisma.$executeRaw`UPDATE "Club" SET language = 'German' WHERE id > 'club-25'`;

    expect(await readAll({ language: 'English' })).toEqual([clubIds(1, 20), clubIds(21, 25)]);
    expect(await readAll({ type: 'game', language: 'English', search: 'club' })).toEqual([clubIds(1, 20), clubIds(21, 25)]);
    expect(await readAll({ type: 'speaking' })).toEqual([[]]);
  });

  it('does not list clubs that have already started', async () => {
    await addUsers(2);
    await addClubs(2, '2020-01-01');

    expect(await findClubs(app, user)).toEqual({ items: [], nextCursor: null });
  });

  it('counts the seats and hides full clubs with freeSeats', async () => {
    await addUsers(5);
    await addClubs(2, '2030-01-01');
    await prisma.$executeRaw`UPDATE "Club" SET "seatsTotal" = 2`;
    await prisma.$executeRaw`
      INSERT INTO "Application" (id, "userId", "clubId", message, status) VALUES
      ('a1', 'user-3', 'club-01', 'hi', 'approved'), ('a2', 'user-4', 'club-01', 'hi', 'approved'), ('a3', 'user-5', 'club-02', 'hi', 'pending')
    `;

    expect((await findClubs(app, user)).items).toMatchObject([{ seatsTaken: 2 }, { seatsTaken: 0 }]);
    expect((await findClubs(app, user, { freeSeats: 'true' })).items).toMatchObject([{ id: 'club-02' }]);
  });

  it('does not skip a request when the first page was reviewed before the second was opened', async () => {
    const club = await addClub(app, user, { seatsTotal: 10 });
    await addUsers(7);
    // The same time for everyone: the hardest case for the order.
    await prisma.$executeRaw`
      INSERT INTO "Application" (id, "userId", "clubId", message, "appliedAt")
      SELECT 'request-' || n, 'user-' || n, ${club}, 'hi', '2026-01-01' FROM generate_series(1, 7) n
    `;

    const first = await findRequests(app, user, club);
    expect(first).toMatchObject({ total: 7, items: [1, 2, 3, 4, 5].map((n) => ({ id: `request-${n}` })) });
    expect(first.items[0]).not.toHaveProperty('createdAt');

    for (const { id } of first.items.slice(0, 2)) await answer(app, user, id, 'approved');

    const second = await findRequests(app, user, club, first.nextCursor as string);
    expect(second).toMatchObject({ total: 5, nextCursor: null });
    expect(second.items.map((item) => item.id)).toEqual(['request-6', 'request-7']);
  });

  it('refuses a cursor it did not make', async () => {
    const club = await addClub(app, user);
    const impossible = Buffer.from(JSON.stringify(['+275760-09-13T00:00:00.000Z', 'a'])).toString('base64url');

    for (const cursor of ['abc', impossible]) {
      await expect(findClubs(app, user, { cursor })).rejects.toThrow(BadRequestException);
      await expect(findRequests(app, user, club, cursor)).rejects.toThrow(BadRequestException);
    }
  });
});
