import { INestApplication } from '@nestjs/common';
import { AlreadyAppliedException } from '../src/applications/applications.errors.js';
import { MeService } from '../src/me/me.service.js';
import { addClub, addUser, answer, applyTo } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Notifications (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const notifications = (userId: string) => app.get(MeService).findNotifications(userId);

  it('tells the host about a new request, and only the host', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, host, { title: 'Chess night' });

    const application = await applyTo(app, guest, club);

    const { items, unread } = await notifications(host);
    expect(unread).toBe(1);
    expect(items).toEqual([expect.objectContaining({
      type: 'request_received',
      read: false,
      data: { requestId: application.id, clubId: club, clubTitle: 'Chess night' },
    })]);
    expect((await notifications(guest)).items).toEqual([]);
  });

  it('tells the guest when the request is approved or declined', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    const other = await addUser(app);
    const club = await addClub(app, host);
    const first = await applyTo(app, guest, club);
    const second = await applyTo(app, other, club);

    await answer(app, host, first.id, 'approved');
    await answer(app, host, second.id, 'declined');

    expect((await notifications(guest)).items.map((item) => item.type)).toEqual(['request_approved']);
    expect((await notifications(other)).items.map((item) => item.type)).toEqual(['request_declined']);
  });

  it('does not notify anyone when the application is refused', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, host);
    await applyTo(app, guest, club);

    await expect(applyTo(app, guest, club)).rejects.toThrow(AlreadyAppliedException);

    expect((await notifications(host)).unread).toBe(1);
  });

  it('marks everything as read for the caller only', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, host);
    const application = await applyTo(app, guest, club);
    await answer(app, host, application.id, 'approved');

    await app.get(MeService).readNotifications(host);

    const mine = await notifications(host);
    expect(mine.unread).toBe(0);
    expect(mine.items.every((item) => item.read)).toBe(true);
    expect((await notifications(guest)).unread).toBe(1);
  });
});
