import { HttpStatus, INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, outbox, registerUser, resetDb, review } from './helpers.js';

const BIG_ID = 7_123_456_789; // does not fit in 32 bits

// Only what the /v1 endpoints add. The rules themselves are tested without HTTP, so this file can go together with the endpoints.
describe('The HTTP API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  it('answers with the right status when a request is accepted, and when it is refused', async () => {
    const [host, guest] = [await registerUser(app), await registerUser(app)];
    const club = await createClub(app, host.token);
    const remove = (path: string, token: string) => request(app.getHttpServer()).delete(path).set(authHeader(token));

    await apply(app, host.token, club.id).expect(HttpStatus.BAD_REQUEST);
    await apply(app, guest.token, 'no-such-club').expect(HttpStatus.NOT_FOUND);
    const first = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;
    await apply(app, guest.token, club.id).expect(HttpStatus.CONFLICT);
    await remove(`/v1/applications/${first.id}`, guest.token).expect(HttpStatus.OK);

    const { id } = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;
    await request(app.getHttpServer()).patch(`/v1/requests/${id}`).set(authHeader(host.token)).send({ status: 'maybe' }).expect(HttpStatus.BAD_REQUEST);
    await review(app, guest.token, id, 'approved').expect(HttpStatus.FORBIDDEN);
    await review(app, host.token, id, 'approved').expect(HttpStatus.OK);
    await review(app, host.token, id, 'declined').expect(HttpStatus.CONFLICT);
    await remove(`/v1/clubs/${club.id}/participation`, guest.token).expect(HttpStatus.OK);

    await remove(`/v1/clubs/${club.id}`, guest.token).expect(HttpStatus.NOT_FOUND);
    await remove(`/v1/clubs/${club.id}`, host.token).expect(HttpStatus.OK);
  });

  it('reads the clubs you go to page by page', async () => {
    const { token, id } = await registerUser(app);
    for (let day = 1; day <= 7; day++) {
      const host = await registerUser(app);
      await createClub(app, host.token, { title: `Club ${day}`, startsAt: `2030-01-0${day}T18:00:00.000Z` });
    }
    await prisma.$executeRaw`
      INSERT INTO "Application" (id, "userId", "clubId", message, status)
      SELECT gen_random_uuid(), ${id}, id, 'hi', 'approved' FROM "Club"
    `;

    const page = async (cursor?: string) =>
      (await request(app.getHttpServer()).get('/v1/me/going').query(cursor ? { cursor } : {}).set(authHeader(token)).expect(HttpStatus.OK)).body;
    const first = await page();
    const second = await page(first.nextCursor);
    const titles = (body: { items: { title: string }[] }) => body.items.map((club) => club.title);

    expect([titles(first), titles(second)]).toEqual([['Club 1', 'Club 2', 'Club 3', 'Club 4', 'Club 5'], ['Club 6', 'Club 7']]);
    expect(second.nextCursor).toBeNull();
    await request(app.getHttpServer()).get('/v1/me/going').query({ cursor: 'abc' }).set(authHeader(token)).expect(HttpStatus.BAD_REQUEST);
  });

  it('counts requests by the route pattern, never by the real id', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token);

    await request(app.getHttpServer()).get(`/v1/clubs/${club.id}`).set(authHeader(host.token)).expect(HttpStatus.OK);

    const text = (await request(app.getHttpServer()).get('/metrics').expect(HttpStatus.OK)).text;
    expect(text).toMatch(/http_request_duration_seconds_count\{[^}]*method="GET"[^}]*route="\/v1\/clubs\/:id"[^}]*status="200"[^}]*\} [1-9]/);
    expect(text).not.toContain(club.id);
  });

  it('keeps the list of validation messages and adds the request id', async () => {
    const res = await request(app.getHttpServer()).post('/v1/auth/login').send({ email: 'nope', password: '' }).expect(400);

    expect(res.body.message).toEqual(expect.arrayContaining(['email must be an email']));
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it.each([
    ['too many seats', { seatsTotal: 3_000_000_000 }],
    ['too many minutes', { durationMin: 3_000_000_000 }],
    ['a week date', { startsAt: '2030-W01-1' }],
    ['a time without minutes', { startsAt: '2030-01-15T18' }],
    ['a time zone without minutes', { startsAt: '2030-01-15T18:00+05' }],
    ['a day that does not exist', { startsAt: '2030-02-30T10:00:00Z' }],
    ['a start in the past', { startsAt: '2020-01-15T18:00:00.000Z' }],
    ['one seat', { seatsTotal: 1 }],
    ['31 seats', { seatsTotal: 31 }],
    ['a length that is not offered', { durationMin: 45 }],
    ['a language that is not offered', { language: 'Klingon' }],
    ['a short title', { title: 'Ze' }],
    ['a long title', { title: 'a'.repeat(61) }],
    ['a short description', { description: 'Practice' }],
    ['a long description', { description: 'a'.repeat(501) }],
    ['a short place', { place: 'x' }],
    ['a null character', { title: 'Ze\u0000bra' }],
  ])('answers 400, not 500, for a club with %s', async (_name, wrong) => {
    const { token } = await registerUser(app);
    const club = {
      title: 'Zebra', description: 'Practice together', type: 'speaking', startsAt: '2030-01-15T18:00:00.000Z',
      durationMin: 60, seatsTotal: 5, language: 'English', place: 'Online', interests: [],
    };

    await request(app.getHttpServer()).post('/v1/clubs').set(authHeader(token)).send({ ...club, ...wrong }).expect(400);
  });

  it('answers 400, not 500, for a search with a null character', async () => {
    const { token } = await registerUser(app);

    await request(app.getHttpServer()).get('/v1/clubs?search=%00').set(authHeader(token)).expect(400);
  });

  // Telegram users get no login token today. These checks keep the API safe if one ever does.
  describe('the API for a user without email and password', () => {
    let id: string;
    let token: string;

    beforeEach(async () => {
      ({ id } = await app.get(TelegramUsers).create({ telegramId: BIG_ID, chatId: BIG_ID, name: 'Dana', interestIds: [1, 2] }));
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

      expect(await app.get(TelegramUsers).find(BIG_ID)).toBeDefined();
    });

    it('cannot log in without a password, even with an email', async () => {
      await prisma.$executeRaw`UPDATE "User" SET email = 'dana@test.dev' WHERE id = ${id}`;

      await request(app.getHttpServer()).post('/v1/auth/login').send({ email: 'dana@test.dev', password: 'password123' })
        .expect(HttpStatus.UNAUTHORIZED);
    });
  });
});
