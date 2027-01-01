import { INestApplication } from '@nestjs/common';
import { MeService } from '../src/me/me.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { addClub, addUser, deleteClub, findClubs } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Club search (e2e)', () => {
  let app: INestApplication;
  let mira: string;
  let dana: string;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);

    mira = await addUser(app, 'Mira Hosty');
    dana = await addUser(app, 'Dana');

    await addClub(app, mira, { title: 'Mafia night', description: 'We are playing board games', place: 'Almaty Cafe' });
    await addClub(app, dana, { title: '100% English', description: 'Talk about books', place: 'Online' });
  });

  const search = async (text: string) => (await findClubs(app, dana, { search: text })).items.map((club) => club.title);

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
    await app.get(MeService).updateName(mira, 'Aidar');

    expect(await search('aida')).toEqual(['Mafia night']);
    expect(await search('hosty')).toEqual([]);
  });

  it('follows a changed title', async () => {
    await app.get(PrismaService).$executeRaw`UPDATE "Club" SET title = 'Werewolf' WHERE title = 'Mafia night'`;

    expect(await search('rewol')).toEqual(['Werewolf']);
    expect(await search('mafia')).toEqual([]);
  });

  it('does not return the search columns when a club is deleted', async () => {
    const { items: [club] } = await findClubs(app, dana, { search: 'mafia' });

    const deleted = await deleteClub(app, mira, club.id);

    expect(deleted).toMatchObject({ title: 'Mafia night', seatsTotal: 5 });
    expect(Object.keys(deleted).filter((key) => key.startsWith('search'))).toEqual([]);
  });
});
