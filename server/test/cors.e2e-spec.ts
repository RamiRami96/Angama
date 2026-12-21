import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { closeTestApp, createTestApp } from './helpers.js';

describe('CORS (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    vi.stubEnv('CORS_ORIGINS', 'https://app.test, https://admin.test');
    app = await createTestApp();
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await closeTestApp(app);
  });

  it('allows the listed origins and no others', async () => {
    const allowed = await request(app.getHttpServer()).get('/health').set('Origin', 'https://admin.test').expect(HttpStatus.OK);
    const other = await request(app.getHttpServer()).get('/health').set('Origin', 'https://evil.test').expect(HttpStatus.OK);

    expect(allowed.headers['access-control-allow-origin']).toBe('https://admin.test');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });
});
