import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Club statistics (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const stats = (token: string, clubId: string) => request(app.getHttpServer()).get(`/v1/clubs/${clubId}/stats`).set(authHeader(token));

  const openedWeeksAgo = (clubId: string, weeks: number) => prisma.$executeRaw`
    UPDATE "Club" SET "createdAt" = date_trunc('week', NOW() AT TIME ZONE 'UTC') - ${weeks}::int * INTERVAL '1 week' WHERE id = ${clubId}
  `;

  // Adds applications sent on the Monday of that week.
  const addApplications = async (clubId: string, weeksAgo: number, status: string, count: number) => {
    const prefix = `${weeksAgo}-${status}-`;
    await prisma.$executeRaw`
      INSERT INTO "User" (id, name, email, "passwordHash")
      SELECT ${prefix} || n, 'Guest', ${prefix} || n || '@test.dev', 'x' FROM generate_series(1, ${count}::int) n
    `;
    await prisma.$executeRaw`
      INSERT INTO "Application" (id, "userId", "clubId", message, status, "createdAt")
      SELECT gen_random_uuid(), ${prefix} || n, ${clubId}, 'hi', ${status}::"ApplicationStatus",
        date_trunc('week', NOW() AT TIME ZONE 'UTC') - ${weeksAgo}::int * INTERVAL '1 week'
      FROM generate_series(1, ${count}::int) n
    `;
  };

  it('counts every status and the approval rate of the answered requests', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token);
    await addApplications(club.id, 0, 'approved', 2);
    await addApplications(club.id, 0, 'declined', 1);
    await addApplications(club.id, 0, 'pending', 4);

    const res = await stats(host.token, club.id).expect(HttpStatus.OK);

    expect(res.body).toMatchObject({ total: 7, pending: 4, approved: 2, declined: 1, approvalRate: 67 });
    expect(res.body).not.toHaveProperty('hostId');
  });

  it('shows the weeks in order, with the quiet ones, the change and the running total', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token);
    await openedWeeksAgo(club.id, 3);
    await addApplications(club.id, 3, 'approved', 2);
    await addApplications(club.id, 2, 'pending', 5);
    await addApplications(club.id, 0, 'pending', 1);

    const { weeks } = (await stats(host.token, club.id).expect(HttpStatus.OK)).body;

    expect(weeks).toEqual([
      { week: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), applications: 2, change: 2, runningTotal: 2 },
      { week: expect.any(String), applications: 5, change: 3, runningTotal: 7 },
      { week: expect.any(String), applications: 0, change: -5, runningTotal: 7 },
      { week: expect.any(String), applications: 1, change: 1, runningTotal: 8 },
    ]);
    expect(weeks.map((row: { week: string }) => new Date(row.week).getUTCDay())).toEqual([1, 1, 1, 1]);
  });

  it('shows the last 8 weeks, but the running total also counts the older ones', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token);
    await openedWeeksAgo(club.id, 10);
    await addApplications(club.id, 10, 'declined', 6);
    await addApplications(club.id, 8, 'pending', 3);
    await addApplications(club.id, 7, 'pending', 1);

    const { total, weeks } = (await stats(host.token, club.id).expect(HttpStatus.OK)).body;

    expect(weeks).toHaveLength(8);
    expect(weeks[0]).toMatchObject({ applications: 1, change: -2, runningTotal: 10 });
    expect(weeks[7].runningTotal).toBe(total);
  });

  it('answers with zeros and no rate for a new club', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token);

    const res = await stats(host.token, club.id).expect(HttpStatus.OK);

    expect(res.body).toMatchObject({ total: 0, pending: 0, approved: 0, declined: 0, approvalRate: null, weeks: [{ applications: 0, change: 0, runningTotal: 0 }] });
  });

  it('is only for the host', async () => {
    const host = await registerUser(app);
    const stranger = await registerUser(app);
    const club = await createClub(app, host.token);

    await stats(stranger.token, club.id).expect(HttpStatus.FORBIDDEN);
    await stats(host.token, 'missing').expect(HttpStatus.NOT_FOUND);
  });
});
