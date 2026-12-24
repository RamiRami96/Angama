import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb } from './helpers.js';

// These fail on a PostgreSQL that is not set to UTC when the app does not ask for UTC itself.
describe('Saved times (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const secondsAgo = (time: string) => Math.abs(Date.now() - new Date(time).getTime()) / 1000;

  it('are the real time for an application and its notification', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);

    const application = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;
    const notifications = (await request(app.getHttpServer()).get('/v1/me/notifications').set(authHeader(host.token))).body;

    expect(secondsAgo(application.appliedAt)).toBeLessThan(60);
    expect(secondsAgo(notifications.items[0].createdAt)).toBeLessThan(60);
  });
});
