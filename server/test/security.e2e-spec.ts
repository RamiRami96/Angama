import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeTestApp, createTestApp, resetDb, resetRateLimits } from './helpers.js';

describe('Security (e2e)', () => {
  describe('headers', () => {
    let app: INestApplication;

    beforeAll(async () => { app = await createTestApp(); });
    afterAll(() => closeTestApp(app));

    it('sets the security headers from helmet and hides the framework name', async () => {
      const res = await request(app.getHttpServer()).get('/live').expect(HttpStatus.OK);

      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBeDefined();
      expect(res.headers['strict-transport-security']).toBeDefined();
    });

    it('lets other origins load uploaded pictures', async () => {
      const res = await request(app.getHttpServer()).get('/').expect(HttpStatus.OK);

      expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    });

    it('sets the headers on error responses too', async () => {
      const res = await request(app.getHttpServer()).get('/no-such-path').expect(HttpStatus.NOT_FOUND);

      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });
  });

  describe('rate limiting', () => {
    let app: INestApplication;

    beforeEach(async () => {
      await resetRateLimits();
      process.env.THROTTLE_DISABLED = 'false';
      app = await createTestApp();
      await resetDb(app);
    });

    afterEach(async () => {
      await closeTestApp(app);
      process.env.THROTTLE_DISABLED = 'true';
    });

    const wrongLogin = () => request(app.getHttpServer()).post('/v1/auth/login').send({ email: 'nobody@test.dev', password: 'wrong-password' });

    it('allows 5 login attempts a minute and then answers 429', async () => {
      for (let i = 0; i < 5; i++) await wrongLogin().expect(HttpStatus.UNAUTHORIZED);

      const blocked = await wrongLogin().expect(HttpStatus.TOO_MANY_REQUESTS);

      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
      expect(blocked.body).toMatchObject({ statusCode: HttpStatus.TOO_MANY_REQUESTS, requestId: blocked.headers['x-request-id'] });
    });

    it('also blocks a correct password once the limit is used up', async () => {
      const body = { name: 'Dana', email: 'dana@test.dev', password: 'password123', interests: ['English'] };
      await request(app.getHttpServer()).post('/v1/auth/register').send(body).expect(HttpStatus.OK);

      for (let i = 0; i < 4; i++) await wrongLogin().expect(HttpStatus.UNAUTHORIZED);
      await request(app.getHttpServer()).post('/v1/auth/login').send(body).expect(HttpStatus.OK);

      await request(app.getHttpServer()).post('/v1/auth/login').send(body).expect(HttpStatus.TOO_MANY_REQUESTS);
    });

    it('limits register separately from login', async () => {
      for (let i = 0; i < 5; i++) await wrongLogin().expect(HttpStatus.UNAUTHORIZED);

      const res = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ name: 'Dana', email: 'dana@test.dev', password: 'password123', interests: ['English'] });

      expect(res.status).toBe(HttpStatus.OK);
    });

    it('does not give other routes the strict login limit', async () => {
      for (let i = 0; i < 20; i++) await request(app.getHttpServer()).get('/v1/me').expect(HttpStatus.UNAUTHORIZED);
    });

    it('still has a generous limit on every route', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 101; i++) statuses.push((await request(app.getHttpServer()).get('/v1/me')).status);

      expect(statuses.slice(0, 100).every((status) => status === HttpStatus.UNAUTHORIZED)).toBe(true);
      expect(statuses[100]).toBe(HttpStatus.TOO_MANY_REQUESTS);
    });

    it('counts the requests to all servers together', async () => {
      const second = await createTestApp();

      try {
        for (let i = 0; i < 5; i++) await wrongLogin().expect(HttpStatus.UNAUTHORIZED);

        await request(second.getHttpServer()).post('/v1/auth/login').send({ email: 'nobody@test.dev', password: 'wrong-password' })
          .expect(HttpStatus.TOO_MANY_REQUESTS);
      } finally {
        await closeTestApp(second);
      }
    });

    it('still limits each server when Redis does not work', async () => {
      const original = process.env.REDIS_URL;
      process.env.REDIS_URL = 'redis://127.0.0.1:1'; // nothing listens here
      const brokenApp = await createTestApp();
      process.env.REDIS_URL = original;
      const login = () => request(brokenApp.getHttpServer()).post('/v1/auth/login').send({ email: 'nobody@test.dev', password: 'wrong-password' });

      try {
        for (let i = 0; i < 5; i++) await login().expect(HttpStatus.UNAUTHORIZED);

        await login().expect(HttpStatus.TOO_MANY_REQUESTS);
      } finally {
        await closeTestApp(brokenApp);
      }
    });
  });
});
