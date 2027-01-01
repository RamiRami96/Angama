import { INestApplication, NotFoundException } from '@nestjs/common';
import { MeService } from '../src/me/me.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramMessages } from '../src/telegram/telegram.messages.js';
import { addClub, addUser, answer, applyTo, deleteClub } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Transactions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let host: string;
  let guest: string;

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
    host = await addUser(app);
    guest = await addUser(app);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const statusOf = async (id: string) => (await prisma.application.findUniqueOrThrow({ where: { id } })).status;

  const messageFailsOnce = () =>
    vi.spyOn(app.get(TelegramMessages, { strict: false }), 'queue').mockRejectedValueOnce(new Error('the server crashed here'));

  it('does not keep an application whose message could not be saved', async () => {
    const club = await addClub(app, host);
    messageFailsOnce();

    await expect(applyTo(app, guest, club)).rejects.toThrow('the server crashed here');

    expect(await prisma.application.count()).toBe(0);
    expect(await prisma.outbox.count()).toBe(0);
  });

  it('does not keep an answer whose message could not be saved, and the host can answer again', async () => {
    const { id } = await applyTo(app, guest, await addClub(app, host));
    messageFailsOnce();

    await expect(answer(app, host, id, 'approved')).rejects.toThrow('the server crashed here');
    expect(await statusOf(id)).toBe('pending');

    await answer(app, host, id, 'approved');
    expect(await statusOf(id)).toBe('approved');
  });

  it('only says "not found" when a club is deleted while its requests are reviewed', async () => {
    const clubs = await Promise.all(Array.from({ length: 10 }, async () => {
      const hostId = await addUser(app);
      const club = await addClub(app, hostId, { seatsTotal: 10 });
      await prisma.$executeRaw`INSERT INTO "User" (id, name) SELECT ${club} || n, 'Guest' FROM generate_series(1, 5) n`;
      const rows = await prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO "Application" (id, "userId", "clubId", message)
        SELECT gen_random_uuid(), ${club} || n, ${club}, 'hi' FROM generate_series(1, 5) n
        RETURNING id
      `;
      return { hostId, club, ids: rows.map((row) => row.id) };
    }));

    const results = await Promise.allSettled(clubs.flatMap(({ hostId, club, ids }) => [
      ...ids.slice(0, 3).map((id) => answer(app, hostId, id, 'approved')),
      deleteClub(app, hostId, club),
      ...ids.slice(3).map((id) => answer(app, hostId, id, 'approved')),
    ]));

    const errors = results.flatMap((result) => (result.status === 'rejected' ? [result.reason as unknown] : []));
    expect(errors.filter((error) => !(error instanceof NotFoundException))).toEqual([]);
    expect(await prisma.club.count()).toBe(0);
  });

  it('tries the review again when it met a deadlock', async () => {
    const { id, clubId } = await applyTo(app, guest, await addClub(app, host));
    const transactions = vi.spyOn(prisma, '$transaction');

    const [result] = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Application" WHERE id = ${id} FOR UPDATE`;
      transactions.mockClear();

      // Holds the club and waits for the request...
      const reviewing = Promise.allSettled([answer(app, host, id, 'approved')]);
      await new Promise((resolve) => setTimeout(resolve, 300));

      // ...while this holds the request and waits for the club.
      await tx.$queryRaw`SELECT id FROM "Club" WHERE id = ${clubId} FOR UPDATE`;

      return { reviewing };
    }).then(({ reviewing }) => reviewing);

    expect(result.status).toBe('fulfilled');
    expect(await statusOf(id)).toBe('approved');
    expect(transactions).toHaveBeenCalledTimes(2);
  });

  it('only says "not found" when the guest deletes the account at the same moment', async () => {
    const { id } = await applyTo(app, guest, await addClub(app, host));

    const [reviewed, deleted] = await Promise.allSettled([answer(app, host, id, 'approved'), app.get(MeService).delete(guest)]);

    expect(deleted.status).toBe('fulfilled');
    if (reviewed.status === 'rejected') expect(reviewed.reason).toBeInstanceOf(NotFoundException);
    expect(await prisma.application.count()).toBe(0);
  });
});
