import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb, review } from './helpers.js';

describe('Notifications (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const notifications = async (token: string) =>
    (await request(app.getHttpServer()).get('/v1/me/notifications').set(authHeader(token)).expect(HttpStatus.OK)).body as {
      items: { type: string; read: boolean; data: { clubTitle: string; clubId: string; requestId: string } }[];
      unread: number;
    };

  it('tells the host about a new request, and only the host', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token, { title: 'Chess night' });

    const application = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;

    const { items, unread } = await notifications(host.token);
    expect(unread).toBe(1);
    expect(items).toEqual([expect.objectContaining({
      type: 'request_received',
      read: false,
      data: { requestId: application.id, clubId: club.id, clubTitle: 'Chess night' },
    })]);
    expect((await notifications(guest.token)).items).toEqual([]);
  });

  it('tells the guest when the request is approved or declined', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const other = await registerUser(app);
    const club = await createClub(app, host.token);
    const first = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;
    const second = (await apply(app, other.token, club.id).expect(HttpStatus.CREATED)).body;

    await review(app, host.token, first.id, 'approved').expect(HttpStatus.OK);
    await review(app, host.token, second.id, 'declined').expect(HttpStatus.OK);

    expect((await notifications(guest.token)).items.map((item) => item.type)).toEqual(['request_approved']);
    expect((await notifications(other.token)).items.map((item) => item.type)).toEqual(['request_declined']);
  });

  it('does not notify anyone when the application is refused', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);
    await apply(app, guest.token, club.id).expect(HttpStatus.CREATED);

    await apply(app, guest.token, club.id).expect(HttpStatus.CONFLICT);

    expect((await notifications(host.token)).unread).toBe(1);
  });

  it('marks everything as read for the caller only', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);
    const application = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;
    await review(app, host.token, application.id, 'approved').expect(HttpStatus.OK);

    await request(app.getHttpServer()).post('/v1/me/notifications/read').set(authHeader(host.token)).expect(HttpStatus.NO_CONTENT);

    const mine = await notifications(host.token);
    expect(mine.unread).toBe(0);
    expect(mine.items.every((item) => item.read)).toBe(true);
    expect((await notifications(guest.token)).unread).toBe(1);
  });

  it('needs a token', async () => {
    await request(app.getHttpServer()).get('/v1/me/notifications').expect(HttpStatus.UNAUTHORIZED);
  });
});
