import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { authHeader, closeTestApp, createTestApp, registerUser, resetDb } from './helpers.js';

describe('API versioning (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  it('serves the API under /v1', async () => {
    const { token } = await registerUser(app);

    await request(app.getHttpServer()).get('/v1/me').set(authHeader(token)).expect(HttpStatus.OK);
  });

  it('does not serve the routes without a version', async () => {
    const { token } = await registerUser(app);

    await request(app.getHttpServer()).get('/me').set(authHeader(token)).expect(HttpStatus.NOT_FOUND);
    await request(app.getHttpServer()).get('/clubs').set(authHeader(token)).expect(HttpStatus.NOT_FOUND);
  });

  it('does not know a version that does not exist', async () => {
    const { token } = await registerUser(app);

    await request(app.getHttpServer()).get('/v2/me').set(authHeader(token)).expect(HttpStatus.NOT_FOUND);
  });

  it('keeps the root route outside of any version', async () => {
    await request(app.getHttpServer()).get('/').expect(HttpStatus.OK);
  });
});
