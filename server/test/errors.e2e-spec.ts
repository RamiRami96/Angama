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

  it.each([
    ['too many seats', { seatsTotal: 3_000_000_000 }],
    ['too many minutes', { durationMin: 3_000_000_000 }],
    ['a week date', { startsAt: '2030-W01-1' }],
    ['a time without minutes', { startsAt: '2030-01-15T18' }],
    ['a time zone without minutes', { startsAt: '2030-01-15T18:00+05' }],
    ['a day that does not exist', { startsAt: '2030-02-30T10:00:00Z' }],
    ['a start in the past', { startsAt: '2020-01-15T18:00:00.000Z' }],
    ['one seat', { seatsTotal: 1 }],
    ['31 seats', { seatsTotal: 31 }],
    ['a length that is not offered', { durationMin: 45 }],
    ['a language that is not offered', { language: 'Klingon' }],
    ['a short title', { title: 'Ze' }],
    ['a long title', { title: 'a'.repeat(61) }],
    ['a short description', { description: 'Practice' }],
    ['a long description', { description: 'a'.repeat(501) }],
    ['a short place', { place: 'x' }],
    ['a null character', { title: 'Ze\u0000bra' }],
  ])('answers 400, not 500, for a club with %s', async (_name, wrong) => {
    const { token } = await registerUser(app);
    const club = {
      title: 'Zebra', description: 'Practice together', type: 'speaking', startsAt: '2030-01-15T18:00:00.000Z',
      durationMin: 60, seatsTotal: 5, language: 'English', place: 'Online', interests: [],
    };

    await request(app.getHttpServer()).post('/v1/clubs').set(authHeader(token)).send({ ...club, ...wrong }).expect(400);
  });

  it('answers 400, not 500, for a list with a null character or an impossible cursor', async () => {
    const { token } = await registerUser(app);
    const cursor = Buffer.from(JSON.stringify(['+275760-09-13T00:00:00.000Z', 'a'])).toString('base64url');

    await request(app.getHttpServer()).get('/v1/clubs?search=%00').set(authHeader(token)).expect(400);
    await request(app.getHttpServer()).get('/v1/clubs').query({ cursor }).set(authHeader(token)).expect(400);
  });
});
