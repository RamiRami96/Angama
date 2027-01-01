import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeTestApp, createTestApp } from './helpers.js';

describe('Security (e2e)', () => {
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

  it('sets the headers on error responses too', async () => {
    const res = await request(app.getHttpServer()).get('/no-such-path').expect(HttpStatus.NOT_FOUND);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it.each(['/', '/docs', '/docs/json', '/v1/me', '/v1/clubs', '/v1/requests/stream', '/uploads/avatars/me.png'])('no longer serves %s of the old app', async (path) => {
    await request(app.getHttpServer()).get(path).expect(HttpStatus.NOT_FOUND);
  });

  it('no longer has a login', async () => {
    await request(app.getHttpServer()).post('/v1/auth/login').send({ email: 'dana@test.dev', password: 'password123' }).expect(HttpStatus.NOT_FOUND);
  });
});
