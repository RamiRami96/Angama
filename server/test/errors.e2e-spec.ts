import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { authHeader, closeTestApp, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Errors and request ids (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  it('puts the same request id in the header and in the error body', async () => {
    const { token } = await registerUser(app);

    const res = await request(app.getHttpServer()).get('/v1/clubs/no-such-club').set(authHeader(token)).expect(404);

    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body).toMatchObject({ statusCode: 404, message: 'Club not found', requestId: res.headers['x-request-id'] });
  });

  it('keeps the request id the client sends', async () => {
    const res = await request(app.getHttpServer()).get('/v1/me').set('x-request-id', 'from-the-phone-1').expect(401);

    expect(res.headers['x-request-id']).toBe('from-the-phone-1');
    expect(res.body.requestId).toBe('from-the-phone-1');
  });

  it('sends a request id on successful responses too', async () => {
    const res = await request(app.getHttpServer()).get('/').expect(200);

    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('keeps the list of validation messages and adds the request id', async () => {
    const res = await request(app.getHttpServer()).post('/v1/auth/login').send({ email: 'nope', password: '' }).expect(400);

    expect(res.body.message).toEqual(expect.arrayContaining(['email must be an email']));
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('answers 400, not 500, for a body that is not valid JSON', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ')
      .expect(400);

    expect(res.body.statusCode).toBe(400);
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });
});
