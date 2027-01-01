import { BadRequestException, INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { addUser } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const BIG_ID = 7_123_456_789; // does not fit in 32 bits

describe('Telegram users (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let users: TelegramUsers;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    users = app.get(TelegramUsers);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const dana = { telegramId: BIG_ID, chatId: BIG_ID, name: 'Dana', interestIds: [1, 2] };
  const row = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } });

  describe('create and find', () => {
    it('creates a user, and finds them again', async () => {
      const created = await users.create(dana);

      expect(created).toEqual({ id: expect.any(String), name: 'Dana' });
      expect(await users.find(BIG_ID)).toEqual(created);
      expect(await row(created.id)).toMatchObject({
        telegramId: BigInt(BIG_ID), telegramChatId: BigInt(BIG_ID), telegramBlockedAt: null,
      });
    });

    it('saves the interests together with the user', async () => {
      const { id } = await users.create(dana);

      const { interests } = await prisma.user.findUniqueOrThrow({ where: { id }, include: { interests: { orderBy: { id: 'asc' } } } });
      expect(interests.map((interest) => interest.id)).toEqual([1, 2]);
    });

    it.each([
      ['a name of one character', { name: 'D' }],
      ['a name of 51 characters', { name: 'D'.repeat(51) }],
      ['no interests', { interestIds: [] }],
      ['an interest that does not exist', { interestIds: [999] }],
    ])('refuses %s and saves nothing', async (_case, wrong) => {
      await expect(users.create({ ...dana, ...wrong })).rejects.toThrow(BadRequestException);

      expect(await prisma.user.count()).toBe(0);
    });

    it('does not find an unknown Telegram ID', async () => {
      await addUser(app);

      expect(await users.find(BIG_ID)).toBeUndefined();
    });

    it('creates one user when many requests come at the same moment', async () => {
      const created = await Promise.all(Array.from({ length: 10 }, () => users.create(dana)));

      expect(new Set(created.map(({ id }) => id)).size).toBe(1);
      expect(await prisma.user.count()).toBe(1);
    });

    it('refuses the same Telegram ID twice in the database itself', async () => {
      await users.create(dana);

      await expect(prisma.$executeRaw`
        INSERT INTO "User" (id, name, "telegramId") VALUES (gen_random_uuid(), 'Other', ${BIG_ID})
      `).rejects.toThrow(/telegramId/);
    });

    it('keeps the name, saves the new chat and makes a user who came back reachable', async () => {
      const { id } = await users.create(dana);
      await prisma.$executeRaw`UPDATE "User" SET name = 'Dana K', "telegramBlockedAt" = NOW() WHERE id = ${id}`;

      expect(await users.create({ ...dana, chatId: BIG_ID + 1 })).toEqual({ id, name: 'Dana K' });
      expect(await row(id)).toMatchObject({ telegramChatId: BigInt(BIG_ID + 1), telegramBlockedAt: null });
    });

    it('makes a user who writes again reachable, also without /start', async () => {
      const created = await users.create(dana);
      await prisma.$executeRaw`UPDATE "User" SET "telegramBlockedAt" = NOW() WHERE id = ${created.id}`;

      expect(await users.find(BIG_ID)).toEqual(created);
      expect(await row(created.id)).toMatchObject({ telegramChatId: BigInt(BIG_ID), telegramBlockedAt: null });
    });

    it('creates different users for different Telegram IDs', async () => {
      await users.create(dana);
      await users.create({ telegramId: BIG_ID + 1, chatId: BIG_ID + 1, name: 'Mira', interestIds: [1] });

      expect(await prisma.user.count()).toBe(2);
    });
  });
});
