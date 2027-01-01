import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeTestApp, createTestApp } from './helpers.js';

describe('Health check (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));

  it.each(['/live', '/ready', '/health'])('answers 200 on %s without a token or a version', async (path) => {
    const res = await request(app.getHttpServer()).get(path).expect(HttpStatus.OK);

    expect(res.body).toEqual({ status: 'ok' });
  });
});
