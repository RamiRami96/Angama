import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { authHeader, closeTestApp, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  it('registers a user and the token opens /me', async () => {
    const { token, id } = await registerUser(app, 'Dana');

    const me = await request(app.getHttpServer()).get('/v1/me').set(authHeader(token)).expect(200);

    expect(me.body).toMatchObject({ id, name: 'Dana', role: 'user', hostedClubId: null });
  });

  it('rejects an email that is already registered, in any letter case', async () => {
    const { email } = await registerUser(app);

    await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ name: 'Other', email: email.toUpperCase(), password: 'password123', interests: ['English'] })
      .expect(409);
  });

  it('refuses the same email in another letter case in the database itself', async () => {
    const { email } = await registerUser(app);

    await expect(app.get(PrismaService).$executeRaw`
      INSERT INTO "User" (id, name, email, "passwordHash")
      VALUES (gen_random_uuid(), 'Other', ${email.toUpperCase()}, 'x')
    `).rejects.toThrow(/lower\(email\)|User_email_lower_key/);
  });

  it('rejects an invalid body with 400', async () => {
    await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ name: 'D', email: 'not-an-email', password: 'short', interests: [] })
      .expect(400);
  });

  it('logs in with the right password and refuses the wrong one', async () => {
    const { email } = await registerUser(app);

    const ok = await request(app.getHttpServer()).post('/v1/auth/login').send({ email, password: 'password123' }).expect(200);
    expect(ok.body.token).toEqual(expect.any(String));

    await request(app.getHttpServer()).post('/v1/auth/login').send({ email, password: 'wrong-password' }).expect(401);
  });

  it('refuses /me without a token or with a broken one', async () => {
    await request(app.getHttpServer()).get('/v1/me').expect(401);
    await request(app.getHttpServer()).get('/v1/me').set(authHeader('garbage')).expect(401);
  });
});
