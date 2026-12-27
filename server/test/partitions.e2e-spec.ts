import { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { apply, closeTestApp, createClub, createTestApp, registerUser, resetDb } from './helpers.js';

type Tx = Pick<PrismaClient, '$executeRawUnsafe' | '$queryRawUnsafe'>;

describe('Notification partitions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const partitions = async (tx: Tx) =>
    (await tx.$queryRawUnsafe<{ name: string }[]>(`
      SELECT inhrelid::regclass::text AS name FROM pg_inherits WHERE inhparent = '"Notification"'::regclass ORDER BY 1
    `)).map(({ name }) => name.replaceAll('"', ''));

  const add = (tx: Tx, userId: string, id: string, createdAt: string) =>
    tx.$executeRawUnsafe(`INSERT INTO "Notification" (id, "userId", type, data, "createdAt") VALUES ('${id}', '${userId}', 'x', '{}', '${createdAt}')`);

  const placeOf = async (tx: Tx, id: string) =>
    (await tx.$queryRawUnsafe<{ place: string }[]>(`SELECT tableoid::regclass::text AS place FROM "Notification" WHERE id = '${id}'`))[0]?.place.replaceAll('"', '');

  // Runs the function as if it were another day, and undoes everything.
  const onDay = (work: (tx: Tx, run: (day: string) => Promise<unknown>) => Promise<void>) => {
    const undo = new Error('undo');

    return prisma.$transaction(async (tx) => {
      await work(tx, (day) => tx.$executeRawUnsafe(`SELECT notification_partitions('${day}'::timestamp)`));
      throw undo;
    }).catch((error) => { if (error !== undo) throw error; });
  };

  it('puts a new notification into a partition of its time, not into the default one', async () => {
    const [host, guest] = [await registerUser(app), await registerUser(app)];
    const club = await createClub(app, host.token);

    await apply(app, guest.token, club.id).expect(201);

    const places = await prisma.$queryRaw<{ place: string }[]>`SELECT tableoid::regclass::text AS place FROM "Notification"`;
    expect(places).toHaveLength(1);
    expect(places[0].place).not.toContain('default');
  });

  it('creates the partitions of this month and the next two, and is safe to run again', async () => {
    await onDay(async (tx, run) => {
      await run('2040-11-15');
      await run('2040-11-15');

      expect(await partitions(tx)).toEqual(expect.arrayContaining(['Notification_2040_11', 'Notification_2040_12', 'Notification_2041_01']));
    });
  });

  it('moves rows out of the default partition when their month gets its own', async () => {
    const user = await registerUser(app);

    await onDay(async (tx, run) => {
      await add(tx, user.id, 'late', '2040-11-10');
      expect(await placeOf(tx, 'late')).toBe('Notification_default');

      await run('2040-11-15');

      expect(await placeOf(tx, 'late')).toBe('Notification_2040_11');
    });
  });

  it('drops a month when all of it is older than 90 days, and not a day earlier', async () => {
    const user = await registerUser(app);

    await onDay(async (tx, run) => {
      await run('2040-11-15');
      await add(tx, user.id, 'november', '2040-11-30 23:00');

      await run('2041-02-28');
      expect(await placeOf(tx, 'november')).toBe('Notification_2040_11');

      await run('2041-03-01');
      expect(await placeOf(tx, 'november')).toBeUndefined();
      expect(await partitions(tx)).not.toContain('Notification_2040_11');
      expect(await partitions(tx)).toContain('Notification_2040_12');
    });
  });
});
