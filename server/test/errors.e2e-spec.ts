import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeTestApp, createTestApp } from './helpers.js';

describe('Errors and request ids (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));

  it('puts the same request id in the header and in the error body', async () => {
    const res = await request(app.getHttpServer()).get('/no-such-path').expect(404);

    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body).toMatchObject({ statusCode: 404, message: 'Cannot GET /no-such-path', requestId: res.headers['x-request-id'] });
  });

  it('keeps the request id the client sends', async () => {
    const res = await request(app.getHttpServer()).get('/no-such-path').set('x-request-id', 'from-nginx-1').expect(404);

    expect(res.headers['x-request-id']).toBe('from-nginx-1');
    expect(res.body.requestId).toBe('from-nginx-1');
  });

  it('sends a request id on successful responses too', async () => {
    const res = await request(app.getHttpServer()).get('/live').expect(200);

    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('answers 400, not 500, for a body that is not valid JSON', async () => {
    const res = await request(app.getHttpServer())
      .post('/telegram/webhook')
      .set('Content-Type', 'application/json')
      .send('{"update_id": ')
      .expect(400);

    expect(res.body.statusCode).toBe(400);
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });
});
