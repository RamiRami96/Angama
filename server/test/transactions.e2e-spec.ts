import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { OutboxService } from '../src/outbox/outbox.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb, review } from './helpers.js';

describe('Transactions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
    // The API only writes to the outbox, so nothing has to listen here.
    vi.stubEnv('RABBITMQ_URL', 'amqp://localhost:5999');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const pushes = () => prisma.$queryRaw<{ payload: object }[]>`SELECT payload FROM "Outbox" WHERE queue = 'push' ORDER BY "createdAt"`;
  const applications = () => prisma.$queryRaw<{ status: string }[]>`SELECT status::text FROM "Application"`;
  const notifications = () => prisma.$queryRaw<{ type: string }[]>`SELECT type FROM "Notification"`;
  const outboxFailsOnce = () => vi.spyOn(app.get(OutboxService), 'add').mockRejectedValueOnce(new Error('the server crashed here') as never);

  it('saves one push together with the application and with the answer', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token, { title: 'Chess' });

    const { id } = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;
    await apply(app, guest.token, club.id).expect(HttpStatus.CONFLICT);
    await review(app, host.token, id, 'approved').expect(HttpStatus.OK);
    await review(app, host.token, id, 'declined').expect(HttpStatus.CONFLICT);

    expect((await pushes()).map((row) => row.payload)).toEqual([
      { userId: host.id, title: 'New request', body: 'Chess' },
      { userId: guest.id, title: 'You are in', body: 'Chess' },
    ]);
  });

  it('does not keep an application whose push could not be saved', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);
    outboxFailsOnce();

    await apply(app, guest.token, club.id).expect(HttpStatus.INTERNAL_SERVER_ERROR);

    expect(await applications()).toEqual([]);
    expect(await notifications()).toEqual([]);
  });

  it('does not keep an answer whose push could not be saved, and the host can answer again', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);
    const { id } = (await apply(app, guest.token, club.id)).body;
    outboxFailsOnce();

    await review(app, host.token, id, 'approved').expect(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(await applications()).toEqual([{ status: 'pending' }]);

    await review(app, host.token, id, 'approved').expect(HttpStatus.OK);
  });

  it('never answers 500 when a club is deleted while its requests are reviewed', async () => {
    const clubs = await Promise.all(Array.from({ length: 10 }, async () => {
      const host = await registerUser(app);
      const club = await createClub(app, host.token, { seatsTotal: 10 });
      await prisma.$executeRaw`
        INSERT INTO "User" (id, name, email, "passwordHash")
        SELECT ${club.id} || n, 'Guest', ${club.id} || n || '@test.dev', 'x' FROM generate_series(1, 5) n
      `;
      const rows = await prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO "Application" (id, "userId", "clubId", message)
        SELECT gen_random_uuid(), ${club.id} || n, ${club.id}, 'hi' FROM generate_series(1, 5) n
        RETURNING id
      `;
      return { host, club, ids: rows.map((row) => row.id) };
    }));

    const answers = await Promise.all(clubs.flatMap(({ host, club, ids }) => [
      ...ids.slice(0, 3).map((id) => review(app, host.token, id, 'approved')),
      request(app.getHttpServer()).delete(`/v1/clubs/${club.id}`).set(authHeader(host.token)),
      ...ids.slice(3).map((id) => review(app, host.token, id, 'approved')),
    ]));

    expect(answers.map((res) => res.status).filter((status) => status !== 200 && status !== 404)).toEqual([]);
  });

  it('tries the review again when it met a deadlock with a guest who deletes the account', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);
    const { id } = (await apply(app, guest.token, club.id)).body;
    const transactions = vi.spyOn(prisma, '$transaction');

    const [answer] = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${guest.id} FOR UPDATE`;
      transactions.mockClear();

      // Holds the application and waits for the user, because of the foreign key of the notification...
      const reviewing = review(app, host.token, id, 'approved').then((res) => res);
      await new Promise((resolve) => setTimeout(resolve, 300));

      // ...while this holds the user and waits for the application.
      await tx.$executeRaw`DELETE FROM "User" WHERE id = ${guest.id}`;

      return [reviewing];
    }).then((waiting) => Promise.all(waiting));

    expect(answer.status).toBe(HttpStatus.NOT_FOUND);
    expect(transactions).toHaveBeenCalledTimes(2);
  });
});
