import { BadRequestException, HttpStatus, INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { authHeader, closeTestApp, createClub, createTestApp, outbox, registerUser, resetDb } from './helpers.js';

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
    it('creates a user without email and password, and finds them again', async () => {
      const created = await users.create(dana);

      expect(created).toEqual({ id: expect.any(String), name: 'Dana' });
      expect(await users.find(BIG_ID)).toEqual(created);
      expect(await row(created.id)).toMatchObject({
        telegramId: BigInt(BIG_ID), telegramChatId: BigInt(BIG_ID), telegramBlockedAt: null, email: null, passwordHash: null,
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
    ])('refuses %s, like the sign-up in the API, and saves nothing', async (_case, wrong) => {
      await expect(users.create({ ...dana, ...wrong })).rejects.toThrow(BadRequestException);

      expect(await prisma.user.count()).toBe(0);
    });

    it('does not find an unknown Telegram ID', async () => {
      await registerUser(app);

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

    it('creates different users for different Telegram IDs, although none has an email', async () => {
      await users.create(dana);
      await users.create({ telegramId: BIG_ID + 1, chatId: BIG_ID + 1, name: 'Mira', interestIds: [1] });

      expect(await prisma.user.count()).toBe(2);
    });
  });

  // Telegram users get no login token today. These checks keep the API safe if one ever does.
  describe('the API for a user without email and password', () => {
    let id: string;
    let token: string;

    beforeEach(async () => {
      ({ id } = await users.create(dana));
      token = await app.get(JwtService, { strict: false }).signAsync({ sub: id });
    });

    it('shows the profile with no email, and never the Telegram IDs', async () => {
      const res = await request(app.getHttpServer()).get('/v1/me').set(authHeader(token)).expect(HttpStatus.OK);

      expect(res.body).toMatchObject({ id, name: 'Dana', email: null, emailVerified: false });
      expect(JSON.stringify(res.body)).not.toMatch(/telegram|7123456789/i);
    });

    it('can host a club that others see', async () => {
      const club = await createClub(app, token);

      const res = await request(app.getHttpServer()).get('/v1/clubs').set(authHeader(token)).expect(HttpStatus.OK);

      expect(res.body.items).toEqual([expect.objectContaining({ id: club.id, organizer: { id, name: 'Dana' } })]);
    });

    it('has no email to confirm', async () => {
      outbox.length = 0;

      await request(app.getHttpServer()).post('/v1/auth/resend-verification').set(authHeader(token)).expect(HttpStatus.BAD_REQUEST);

      expect(outbox).toEqual([]);
    });

    it('refuses to delete the account with a password, and keeps it', async () => {
      await request(app.getHttpServer()).delete('/v1/me').set(authHeader(token)).send({ password: 'null' }).expect(HttpStatus.FORBIDDEN);

      expect(await users.find(BIG_ID)).toBeDefined();
    });

    it('cannot log in without a password, even with an email', async () => {
      await prisma.$executeRaw`UPDATE "User" SET email = 'dana@test.dev' WHERE id = ${id}`;

      await request(app.getHttpServer()).post('/v1/auth/login').send({ email: 'dana@test.dev', password: 'password123' })
        .expect(HttpStatus.UNAUTHORIZED);
    });
  });
});
