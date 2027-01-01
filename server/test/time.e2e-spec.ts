import { INestApplication } from '@nestjs/common';
import { MeService } from '../src/me/me.service.js';
import { addClub, addUser, answer, applyTo } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

// These fail on a PostgreSQL that is not set to UTC when the app does not ask for UTC itself.
describe('Saved times (e2e)', () => {
  let app: INestApplication;
  let host: string;
  let guest: string;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);
    host = await addUser(app);
    guest = await addUser(app);
  });

  const secondsAgo = (time: Date | null) => Math.abs(Date.now() - (time as Date).getTime()) / 1000;

  it('are the real time for an application and its answer', async () => {
    const application = await applyTo(app, guest, await addClub(app, host));
    const answered = await answer(app, host, application.id, 'approved');

    expect(secondsAgo(application.appliedAt)).toBeLessThan(60);
    expect(secondsAgo(answered.reviewedAt)).toBeLessThan(60);
  });

  it('are the real time for a notification', async () => {
    await applyTo(app, guest, await addClub(app, host));

    const { items } = await app.get(MeService).findNotifications(host);

    expect(secondsAgo(items[0].createdAt)).toBeLessThan(60);
  });
});
