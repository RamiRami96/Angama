import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb, review } from './helpers.js';

describe('Clubs and applications (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  // The API does not allow such a small club, but it is the shortest way to a full one.
  const createOneSeatClub = async (token: string) => {
    const club = await createClub(app, token);
    await app.get(PrismaService).club.update({ where: { id: club.id }, data: { seatsTotal: 1 } });

    return club;
  };

  const getClub = (token: string, clubId: string) =>
    request(app.getHttpServer()).get(`/v1/clubs/${clubId}`).set(authHeader(token));

  describe('creating a club', () => {
    it('makes the creator the host', async () => {
      const host = await registerUser(app, 'Hosty');
      const { id } = await createClub(app, host.token, { seatsTotal: 3 });

      const club = await getClub(host.token, id).expect(200);

      expect(club.body).toMatchObject({
        seatsTotal: 3,
        seatsTaken: 0,
        myStatus: 'host',
        organizer: { id: host.id, name: 'Hosty' },
      });
    });

    it('lets a user host only one club', async () => {
      const host = await registerUser(app);
      await createClub(app, host.token);

      await request(app.getHttpServer())
        .post('/v1/clubs')
        .set(authHeader(host.token))
        .send({
          title: 'Second', description: 'Practice together', type: 'speaking', startsAt: new Date(Date.now() + 86_400_000).toISOString(),
          durationMin: 60, seatsTotal: 5, language: 'English', place: 'Online', interests: [],
        })
        .expect(409);
    });

    it('lets only the host delete the club, and the club is gone afterwards', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);

      await request(app.getHttpServer()).delete(`/v1/clubs/${club.id}`).set(authHeader(guest.token)).expect(HttpStatus.NOT_FOUND);
      await request(app.getHttpServer()).delete(`/v1/clubs/${club.id}`).set(authHeader(host.token)).expect(HttpStatus.OK);
      await getClub(host.token, club.id).expect(HttpStatus.NOT_FOUND);
    });

    it('shows the club to another user with myStatus "none"', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      await createClub(app, host.token);

      const list = await request(app.getHttpServer()).get('/v1/clubs').set(authHeader(guest.token)).expect(200);

      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0].myStatus).toBe('none');
    });
  });

  describe('filtering by date', () => {
    it('includes the whole day, from midnight up to the next midnight', async () => {
      const times = {
        before: '2030-01-14T23:59:59.999Z',
        start: '2030-01-15T00:00:00.000Z',
        end: '2030-01-15T23:59:59.999Z',
        after: '2030-01-16T00:00:00.000Z',
      };
      let token = '';

      for (const [title, startsAt] of Object.entries(times)) {
        ({ token } = await registerUser(app));
        await createClub(app, token, { title, startsAt });
      }

      const titles = async (path: string) => {
        const res = await request(app.getHttpServer()).get(path).set(authHeader(token)).expect(HttpStatus.OK);
        return (res.body.items as { title: string }[]).map((club) => club.title);
      };

      expect(await titles('/v1/clubs?date=2030-01-15')).toEqual(['start', 'end']);
      expect(await titles('/v1/clubs')).toEqual(['before', 'start', 'end', 'after']);
    });
  });

  describe('applying', () => {
    it('creates a pending application', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);

      const res = await apply(app, guest.token, club.id).expect(201);

      expect(res.body).toMatchObject({ status: 'pending', clubId: club.id, userId: guest.id });
      expect((await getClub(guest.token, club.id)).body.myStatus).toBe('pending');
    });

    it('refuses a second application to the same club', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);

      await apply(app, guest.token, club.id).expect(201);
      await apply(app, guest.token, club.id).expect(409);
    });

    it('refuses the host applying to their own club', async () => {
      const host = await registerUser(app);
      const club = await createClub(app, host.token);

      await apply(app, host.token, club.id).expect(400);
    });

    it('returns 404 for a club that does not exist', async () => {
      const guest = await registerUser(app);

      await apply(app, guest.token, 'no-such-club').expect(404);
    });
  });

  describe('reviewing', () => {
    it('lets the host list pending requests and approve one', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app, 'Guesty');
      const club = await createClub(app, host.token);
      const application = (await apply(app, guest.token, club.id)).body;

      const requests = await request(app.getHttpServer())
        .get(`/v1/clubs/${club.id}/requests`)
        .set(authHeader(host.token))
        .expect(200);

      expect(requests.body.total).toBe(1);
      expect(requests.body.items[0]).toMatchObject({ id: application.id, user: { id: guest.id, name: 'Guesty' } });

      const approved = await review(app, host.token, application.id, 'approved').expect(200);

      expect(approved.body.status).toBe('approved');
      expect((await getClub(guest.token, club.id)).body).toMatchObject({ seatsTaken: 1, myStatus: 'approved' });
    });

    it('does not take a seat when the request is declined', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);
      const application = (await apply(app, guest.token, club.id)).body;

      await review(app, host.token, application.id, 'declined').expect(200);

      expect((await getClub(guest.token, club.id)).body).toMatchObject({ seatsTaken: 0, myStatus: 'declined' });
    });

    it('lets only the host review', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);
      const application = (await apply(app, guest.token, club.id)).body;

      await review(app, guest.token, application.id, 'approved').expect(403);
      await request(app.getHttpServer())
        .get(`/v1/clubs/${club.id}/requests`)
        .set(authHeader(guest.token))
        .expect(403);
    });

    it('refuses to review the same request twice', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);
      const application = (await apply(app, guest.token, club.id)).body;

      await review(app, host.token, application.id, 'approved').expect(200);
      await review(app, host.token, application.id, 'declined').expect(409);
    });

    it('rejects an invalid status with 400', async () => {
      const host = await registerUser(app);

      await request(app.getHttpServer())
        .patch('/v1/requests/whatever')
        .set(authHeader(host.token))
        .send({ status: 'maybe' })
        .expect(400);
    });
  });

  describe('when the club is full', () => {
    it('refuses new applications', async () => {
      const host = await registerUser(app);
      const first = await registerUser(app);
      const late = await registerUser(app);
      const club = await createOneSeatClub(host.token);

      const application = (await apply(app, first.token, club.id)).body;
      await review(app, host.token, application.id, 'approved').expect(200);

      await apply(app, late.token, club.id).expect(409);
    });

    it('refuses to approve one more request than there are seats', async () => {
      const host = await registerUser(app);
      const first = await registerUser(app);
      const second = await registerUser(app);
      const club = await createOneSeatClub(host.token);

      const a = (await apply(app, first.token, club.id)).body;
      const b = (await apply(app, second.token, club.id)).body;

      await review(app, host.token, a.id, 'approved').expect(200);
      await review(app, host.token, b.id, 'approved').expect(409);
    });

    it('frees the seat when a member leaves', async () => {
      const host = await registerUser(app);
      const member = await registerUser(app);
      const club = await createOneSeatClub(host.token);
      const application = (await apply(app, member.token, club.id)).body;
      await review(app, host.token, application.id, 'approved').expect(200);

      await request(app.getHttpServer()).delete(`/v1/clubs/${club.id}/participation`).set(authHeader(member.token)).expect(200);

      expect((await getClub(host.token, club.id)).body.seatsTaken).toBe(0);
    });

    it('never approves more requests than there are seats, even when they arrive together', async () => {
      const host = await registerUser(app);
      const club = await createClub(app, host.token, { seatsTotal: 3 });

      const applicationIds: string[] = [];
      for (let i = 0; i < 25; i++) {
        const guest = await registerUser(app);
        applicationIds.push((await apply(app, guest.token, club.id)).body.id);
      }

      const responses = await Promise.all(applicationIds.map((id) => review(app, host.token, id, 'approved')));
      const statuses = responses.map((res) => res.status).sort((a, b) => a - b);

      const [{ count }] = await app.get(PrismaService).$queryRaw<{ count: number }[]>`
        SELECT CAST(COUNT(*) AS integer) AS count FROM "Application" WHERE "clubId" = ${club.id} AND status = 'approved'
      `;

      expect(count).toBe(3);
      expect(statuses).toEqual([200, 200, 200, ...Array(22).fill(409)]);
    });

    it('reviews the same request only once when two answers arrive together', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);
      const application = (await apply(app, guest.token, club.id)).body;

      const responses = await Promise.all([
        review(app, host.token, application.id, 'approved'),
        review(app, host.token, application.id, 'declined'),
      ]);

      expect(responses.map((res) => res.status).sort((a, b) => a - b)).toEqual([200, 409]);
    });
  });

  describe('withdrawing', () => {
    it('removes a pending application but not an approved one', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);
      const application = (await apply(app, guest.token, club.id)).body;

      await review(app, host.token, application.id, 'approved').expect(200);
      await request(app.getHttpServer()).delete(`/v1/applications/${application.id}`).set(authHeader(guest.token)).expect(404);
    });

    it('lets the owner withdraw a pending application and apply again', async () => {
      const host = await registerUser(app);
      const guest = await registerUser(app);
      const club = await createClub(app, host.token);
      const application = (await apply(app, guest.token, club.id)).body;

      await request(app.getHttpServer()).delete(`/v1/applications/${application.id}`).set(authHeader(guest.token)).expect(200);
      await apply(app, guest.token, club.id).expect(201);
    });
  });

  it('refuses a request to a club that has started with 409', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);
    await app.get(PrismaService).club.update({ where: { id: club.id }, data: { startsAt: new Date(Date.now() - 60_000) } });

    const res = await apply(app, guest.token, club.id).expect(HttpStatus.CONFLICT);

    expect(res.body).toMatchObject({ statusCode: 409, message: 'This club has already started', error: 'Conflict' });
  });
});
