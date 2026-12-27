import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, lastMailTo, outbox, registerUser, removed, resetDb, tokenIn } from './helpers.js';

describe('Account flows (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);
    outbox.length = 0;
  });

  const post = (path: string) => request(app.getHttpServer()).post(`/v1/auth/${path}`);
  const login = (email: string, password = 'password123') => post('login').send({ email, password });
  const me = (token: string) => request(app.getHttpServer()).get('/v1/me').set(authHeader(token));

  describe('email verification', () => {
    it('sends a token on register and starts as not verified', async () => {
      const user = await registerUser(app);

      expect(lastMailTo(user.email)?.subject).toContain('Confirm');
      expect((await me(user.token)).body.emailVerified).toBe(false);
    });

    it('verifies the email with the token from the mail', async () => {
      const user = await registerUser(app);

      await post('verify-email').send({ token: tokenIn(lastMailTo(user.email)) }).expect(HttpStatus.NO_CONTENT);

      expect((await me(user.token)).body.emailVerified).toBe(true);
    });

    it('accepts a token only once', async () => {
      const user = await registerUser(app);
      const token = tokenIn(lastMailTo(user.email));

      await post('verify-email').send({ token }).expect(HttpStatus.NO_CONTENT);
      await post('verify-email').send({ token }).expect(HttpStatus.BAD_REQUEST);
    });

    it('rejects an unknown token', async () => {
      await post('verify-email').send({ token: 'nope' }).expect(HttpStatus.BAD_REQUEST);
    });

    it('rejects an expired token', async () => {
      const user = await registerUser(app);
      await app.get(PrismaService).$executeRaw`UPDATE "EmailToken" SET "expiresAt" = (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 minute'`;

      await post('verify-email').send({ token: tokenIn(lastMailTo(user.email)) }).expect(HttpStatus.BAD_REQUEST);
    });

    it('resends a new token', async () => {
      const user = await registerUser(app);
      outbox.length = 0;

      await post('resend-verification').set(authHeader(user.token)).expect(HttpStatus.NO_CONTENT);

      await post('verify-email').send({ token: tokenIn(lastMailTo(user.email)) }).expect(HttpStatus.NO_CONTENT);
    });

    it('needs a login to resend', async () => {
      await post('resend-verification').expect(HttpStatus.UNAUTHORIZED);
    });

    it('is not verified any more after the email changes', async () => {
      const user = await registerUser(app);
      await post('verify-email').send({ token: tokenIn(lastMailTo(user.email)) }).expect(HttpStatus.NO_CONTENT);

      const res = await request(app.getHttpServer()).patch('/v1/me').set(authHeader(user.token))
        .send({ name: 'Test User', email: 'changed@test.dev', city: '', interests: ['English'] }).expect(HttpStatus.OK);

      expect(res.body.emailVerified).toBe(false);
    });

    it('does not let a token mailed to the old address confirm the new one', async () => {
      const user = await registerUser(app);
      const oldToken = tokenIn(lastMailTo(user.email));

      await request(app.getHttpServer()).patch('/v1/me').set(authHeader(user.token))
        .send({ name: 'Test User', email: 'changed@test.dev', city: '', interests: ['English'] }).expect(HttpStatus.OK);

      await post('verify-email').send({ token: oldToken }).expect(HttpStatus.BAD_REQUEST);
    });

    it('stays verified when the email is saved unchanged', async () => {
      const user = await registerUser(app);
      await post('verify-email').send({ token: tokenIn(lastMailTo(user.email)) }).expect(HttpStatus.NO_CONTENT);

      const res = await request(app.getHttpServer()).patch('/v1/me').set(authHeader(user.token))
        .send({ name: 'New Name', email: user.email.toUpperCase(), city: '', interests: ['English'] }).expect(HttpStatus.OK);

      expect(res.body.emailVerified).toBe(true);
    });
  });

  describe('password reset', () => {
    const forgot = (email: string) => post('forgot-password').send({ email });
    const reset = (token: string, password = 'new-password123') => post('reset-password').send({ token, password });

    it('answers the same for a registered and an unknown email, and mails only the registered one', async () => {
      const user = await registerUser(app);
      outbox.length = 0;

      await forgot(user.email).expect(HttpStatus.NO_CONTENT);
      await forgot('nobody@test.dev').expect(HttpStatus.NO_CONTENT);

      expect(outbox.map((mail) => mail.to)).toEqual([user.email]);
    });

    it('sets a new password: the new one works and the old one does not', async () => {
      const user = await registerUser(app);
      await forgot(user.email);

      await reset(tokenIn(lastMailTo(user.email))).expect(HttpStatus.NO_CONTENT);

      await login(user.email, 'new-password123').expect(HttpStatus.OK);
      await login(user.email, 'password123').expect(HttpStatus.UNAUTHORIZED);
    });

    it('accepts a token only once', async () => {
      const user = await registerUser(app);
      await forgot(user.email);
      const token = tokenIn(lastMailTo(user.email));

      await reset(token).expect(HttpStatus.NO_CONTENT);
      await reset(token, 'another-password1').expect(HttpStatus.BAD_REQUEST);

      await login(user.email, 'new-password123').expect(HttpStatus.OK);
    });

    it('rejects an unknown or expired token', async () => {
      const user = await registerUser(app);
      await forgot(user.email);
      const token = tokenIn(lastMailTo(user.email));
      await app.get(PrismaService).$executeRaw`UPDATE "EmailToken" SET "expiresAt" = (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 minute'`;

      await reset('nope').expect(HttpStatus.BAD_REQUEST);
      await reset(token).expect(HttpStatus.BAD_REQUEST);
      await login(user.email).expect(HttpStatus.OK);
    });

    it('does not accept an email-verification token as a reset token', async () => {
      const user = await registerUser(app);

      await reset(tokenIn(lastMailTo(user.email))).expect(HttpStatus.BAD_REQUEST);
      await login(user.email).expect(HttpStatus.OK);
    });

    it('logs the user out everywhere', async () => {
      const user = await registerUser(app);
      await forgot(user.email);

      await reset(tokenIn(lastMailTo(user.email))).expect(HttpStatus.NO_CONTENT);

      await post('refresh').send({ refreshToken: user.refreshToken }).expect(HttpStatus.UNAUTHORIZED);
    });

  });

  describe('account deletion', () => {
    const remove = (token: string, password = 'password123') => request(app.getHttpServer()).delete('/v1/me').set(authHeader(token)).send({ password });

    it('removes the user with the club, the requests and the photo, and ends every session', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);
      await apply(app, guest.token, club.id).expect(HttpStatus.CREATED);
      removed.length = 0;
      const photo = (await request(app.getHttpServer()).post('/v1/me/avatar').set(authHeader(host.token)).attach('file', Buffer.from('png'), { filename: 'me', contentType: 'image/png' })).body.avatarUrl;

      await remove(host.token).expect(HttpStatus.NO_CONTENT);

      expect(removed).toEqual([photo]);
      await me(host.token).expect(HttpStatus.UNAUTHORIZED);
      await post('refresh').send({ refreshToken: host.refreshToken }).expect(HttpStatus.UNAUTHORIZED);
      await login(host.email).expect(HttpStatus.UNAUTHORIZED);
      await request(app.getHttpServer()).get(`/v1/clubs/${club.id}`).set(authHeader(guest.token)).expect(HttpStatus.NOT_FOUND);
      expect((await request(app.getHttpServer()).get('/v1/me/applications').set(authHeader(guest.token))).body).toEqual([]);
    });

    it('keeps the account when the password is wrong or missing', async () => {
      const user = await registerUser(app);

      await remove(user.token, 'not-my-password').expect(HttpStatus.FORBIDDEN);
      await request(app.getHttpServer()).delete('/v1/me').set(authHeader(user.token)).expect(HttpStatus.BAD_REQUEST);

      await me(user.token).expect(HttpStatus.OK);
    });

    it('needs a login', async () => {
      await request(app.getHttpServer()).delete('/v1/me').expect(HttpStatus.UNAUTHORIZED);
    });
  });
});
