import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Club search (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let hostToken: string;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);

    const mira = await registerUser(app, 'Mira Hosty');
    const dana = await registerUser(app, 'Dana');
    hostToken = mira.token;
    token = dana.token;

    await createClub(app, mira.token, { title: 'Mafia night', description: 'We are playing board games', place: 'Almaty Cafe' });
    await createClub(app, dana.token, { title: '100% English', description: 'Talk about books', place: 'Online' });
  });

  const search = async (text: string) => {
    const res = await request(app.getHttpServer()).get('/v1/clubs').query({ search: text }).set(authHeader(token)).expect(HttpStatus.OK);

    return (res.body.items as { title: string }[]).map((club) => club.title);
  };

  it.each([
    ['the start of a title', 'maf'],
    ['the middle of a title, in any letter case', 'AFI'],
    ['a part of the place', 'lmat'],
    ['a part of the organizer name', 'host'],
    ['another form of a word in the description', 'played game'],
  ])('finds a club by %s', async (_name, text) => {
    expect(await search(text)).toEqual(['Mafia night']);
  });

  it('finds nothing for a word that is nowhere', async () => {
    expect(await search('chess')).toEqual([]);
  });

  it('reads % and _ as plain characters', async () => {
    expect(await search('100%')).toEqual(['100% English']);
    expect(await search('m_fia')).toEqual([]);
  });

  it.each(['"', "'", '-', '&|!', 'the', '(:*'])('does not break on %s', async (text) => {
    await search(text);
  });

  it('follows the host to a new name', async () => {
    await request(app.getHttpServer()).patch('/v1/me').set(authHeader(hostToken))
      .send({ name: 'Aidar', email: 'aidar@test.dev', city: 'Almaty', interests: ['English'] })
      .expect(HttpStatus.OK);

    expect(await search('aida')).toEqual(['Mafia night']);
    expect(await search('hosty')).toEqual([]);
  });

  it('follows a changed title', async () => {
    await app.get(PrismaService).$executeRaw`UPDATE "Club" SET title = 'Werewolf' WHERE title = 'Mafia night'`;

    expect(await search('rewol')).toEqual(['Werewolf']);
    expect(await search('mafia')).toEqual([]);
  });

  it('does not send the search columns when a club is deleted', async () => {
    const { body } = await request(app.getHttpServer()).get('/v1/clubs').query({ search: 'mafia' }).set(authHeader(token));

    const deleted = await request(app.getHttpServer()).delete(`/v1/clubs/${body.items[0].id}`).set(authHeader(hostToken)).expect(HttpStatus.OK);

    expect(deleted.body).toMatchObject({ title: 'Mafia night', seatsTotal: 5 });
    expect(Object.keys(deleted.body as object).filter((key) => key.startsWith('search'))).toEqual([]);
  });
});
