import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Constraint errors (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const changeEmail = (token: string, email: string) => request(app.getHttpServer()).patch('/v1/me').set(authHeader(token))
    .send({ name: 'New Name', email, city: 'Almaty', interests: ['English'] });

  it('answers 409 for an email of another user, and changes nothing', async () => {
    const dana = await registerUser(app, 'Dana');
    const mira = await registerUser(app, 'Mira');

    const res = await changeEmail(mira.token, dana.email.toUpperCase()).expect(HttpStatus.CONFLICT);

    expect(res.body.message).toBe('this email already registered');
    const me = await request(app.getHttpServer()).get('/v1/me').set(authHeader(mira.token));
    expect(me.body).toMatchObject({ name: 'Mira', email: mira.email });
  });

  it('answers 409 when another user takes the email at the same moment', async () => {
    const dana = await registerUser(app);
    const mira = await registerUser(app);

    const [answer] = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`UPDATE "User" SET email = 'same@test.dev' WHERE id = ${dana.id}`;

      // Cannot see the new email yet, so it waits on the unique index until this transaction ends.
      const waiting = changeEmail(mira.token, 'same@test.dev').then((res) => res);
      await new Promise((resolve) => setTimeout(resolve, 300));

      return [waiting];
    }).then((waiting) => Promise.all(waiting));

    expect(answer.status).toBe(HttpStatus.CONFLICT);
  });

  it('answers 401 when the account was deleted but its token still works', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token);
    const gone = await registerUser(app);
    await request(app.getHttpServer()).delete('/v1/me').set(authHeader(gone.token)).send({ password: 'password123' }).expect(HttpStatus.NO_CONTENT);

    const post = (path: string, body: object) => request(app.getHttpServer()).post(path).set(authHeader(gone.token)).send(body);

    await apply(app, gone.token, club.id).expect(HttpStatus.UNAUTHORIZED);
    await post('/v1/me/push-token', { token: 'ExponentPushToken[x]' }).expect(HttpStatus.UNAUTHORIZED);
    await post('/v1/clubs', {
      title: 'Zebra', description: 'Practice together', type: 'speaking', startsAt: '2030-01-15T18:00:00.000Z',
      durationMin: 60, seatsTotal: 5, language: 'English', place: 'Online', interests: [],
    }).expect(HttpStatus.UNAUTHORIZED);
  });
});
