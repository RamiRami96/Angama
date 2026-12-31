import { HttpStatus, INestApplication } from '@nestjs/common';
import { Redis } from 'ioredis';
import { execFileSync } from 'node:child_process';
import { CacheService } from '../src/cache/cache.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, pressUpdate, send, textUpdate, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('Telegram find clubs (e2e)', () => {
  const telegram = new FakeTelegram();
  const redis = new Redis(process.env.REDIS_URL as string);
  let app: INestApplication;
  let second: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    turnBotOn(await telegram.start());
    app = await createTestApp();
    second = await createTestApp();
    prisma = app.get(PrismaService);
    for (const server of [app, second]) await vi.waitFor(() => server.get(CacheService).isMarked('ready?'));
  });

  afterAll(async () => {
    await closeTestApp(app);
    await closeTestApp(second);
    await telegram.stop();
    redis.disconnect();
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    await resetDb(app);
    await redis.del('telegram:session:42', 'telegram:search:42');
    await app.get(TelegramUsers).create({ telegramId: 42, chatId: 42, name: 'Dana', interestIds: [1] });
    telegram.reset();
  });

  const addClub = async (title: string, club: object = {}, members = 0) => {
    const host = await prisma.user.create({ data: { name: `Host of ${title}` } });
    const { id } = await prisma.club.create({
      data: {
        hostId: host.id, title, description: 'Talk', type: 'speaking', startsAt: new Date(Date.now() + DAY),
        durationMin: 60, place: 'Online', language: 'English', seatsTotal: 2, ...club,
      },
    });

    for (let i = 0; i < members; i++) {
      const user = await prisma.user.create({ data: { name: 'Member' } });
      await prisma.application.create({ data: { userId: user.id, clubId: id, message: '', status: 'approved' } });
    }

    return id;
  };

  const press = (data: string, server = app) => send(server, pressUpdate(data)).expect(HttpStatus.OK);
  const say = (text: string) => send(app, textUpdate(text)).expect(HttpStatus.OK);
  const labels = () => telegram.buttons.map(({ text }) => text);
  const data = (label: string) => telegram.buttons.find(({ text }) => text === label)!.callback_data;
  const shown = () => telegram.bodies('editMessageText').at(-1)?.text ?? '';
  const title = () => shown().split('\n')[0];
  const lastAnswer = () => telegram.bodies('answerCallbackQuery').at(-1)?.text;

  const find = async (filter: string) => {
    await say(texts.find);
    await press(data(filter));
  };

  // Presses Next until it is gone.
  const allTitles = async () => {
    const titles = [title()];

    while (labels().includes(texts.next)) {
      await press(data(texts.next));
      titles.push(title());
    }

    return titles;
  };

  it('gives a known user the keyboard with "Find a club"', async () => {
    await say('/start');

    expect(telegram.sent[0].reply_markup).toMatchObject({ keyboard: [[{ text: texts.find }, { text: texts.host }], [{ text: texts.myClubs }, { text: texts.profile }]] });
  });

  it('shows the filters, and then a club in the same message', async () => {
    await addClub('Zebra');
    await say(texts.find);
    expect(labels()).toEqual(['All upcoming', 'This week', 'Online', 'English', 'Free seats', 'Speaking clubs', 'Games']);

    await press(data('All upcoming'));

    expect(title()).toBe('Zebra');
    expect(shown()).toContain('Organizer: Host of Zebra');
    expect(labels()).toEqual([texts.apply, texts.share, texts.changeFilter]);
    expect(telegram.sent).toHaveLength(1);

    await press(data(texts.changeFilter));
    expect(labels()).toContain('This week');
  });

  it.each([
    ['All upcoming', ['Fits', 'Other']],
    ['This week', ['Fits']],
    ['Online', ['Fits']],
    ['English', ['Fits']],
    ['Free seats', ['Fits']],
    ['Speaking clubs', ['Fits']],
    ['Games', ['Other']],
  ])('filter "%s" finds the right clubs', async (filter, expected) => {
    await addClub('Fits');
    await addClub('Other', { startsAt: new Date(Date.now() + 8 * DAY), place: 'Library', language: 'Kazakh', type: 'game' }, 2);
    await addClub('Past', { startsAt: new Date(Date.now() - HOUR) });

    await find(filter);

    expect(await allTitles()).toEqual(expected);
  });

  it('says that nothing was found, and lets the user change the filter', async () => {
    await find('Games');

    expect(shown()).toBe(texts.noClubs);
    expect(labels()).toEqual([texts.changeFilter]);
  });

  it('goes forward past one page of the search, and back, on any server', async () => {
    const names = Array.from({ length: 23 }, (_, i) => `Club ${i + 1}`);
    for (const [i, name] of names.entries()) await addClub(name, { startsAt: new Date(Date.now() + DAY + i * HOUR) });

    await find('All upcoming');
    expect(labels()).toEqual([texts.apply, texts.share, texts.next, texts.changeFilter]);
    expect(await allTitles()).toEqual(names);
    expect(labels()).toEqual([texts.apply, texts.share, texts.back, texts.changeFilter]);

    await press(data(texts.back), second);
    expect(title()).toBe('Club 22');
    expect(telegram.sent).toHaveLength(1);
    expect(telegram.calls.flatMap(({ body }) => body.reply_markup?.inline_keyboard?.flat() ?? [])
      .every((button) => Buffer.byteLength(button.callback_data ?? '') <= 64)).toBe(true);
  });

  it('shows the same club when Next is pressed twice', async () => {
    for (const [i, name] of ['A', 'B', 'C'].entries()) await addClub(name, { startsAt: new Date(Date.now() + DAY + i * HOUR) });
    await find('All upcoming');
    const next = data(texts.next);

    await Promise.all([press(next), press(next, second)]);

    expect(title()).toBe('B');
  });

  it('shows fresh seats, and no Apply button on a full club', async () => {
    const id = await addClub('Zebra', { seatsTotal: 1 });
    await addClub('Next one', { startsAt: new Date(Date.now() + 2 * DAY) });
    await find('All upcoming');
    expect(shown()).toContain('Free seats: 1 of 1');

    const user = await prisma.user.create({ data: { name: 'Quick' } });
    await prisma.application.create({ data: { userId: user.id, clubId: id, message: '', status: 'approved' } });
    await press(data(texts.next));
    await press(data(texts.back));

    expect(shown()).toContain('No free seats');
    expect(labels()).not.toContain(texts.apply);
  });

  it('says that a club was deleted or has started, and still goes on', async () => {
    const ids: string[] = [];
    for (const [i, name] of ['A', 'Deleted', 'Started', 'D'].entries()) ids.push(await addClub(name, { startsAt: new Date(Date.now() + DAY + i * HOUR) }));
    await find('All upcoming');
    await prisma.club.delete({ where: { id: ids[1] } });
    await prisma.club.update({ where: { id: ids[2] }, data: { startsAt: new Date(Date.now() - HOUR) } });

    await press(data(texts.next));
    expect(shown()).toBe(texts.clubDeleted);
    await press(data(texts.next));
    expect(shown()).toBe(texts.clubStarted);
    await press(data(texts.next));
    expect(title()).toBe('D');
  });

  it('refuses old and changed buttons', async () => {
    const id = await addClub('Zebra');
    await find('All upcoming');

    for (const wrong of ['find:nonsense', 'find:constructor', 'club:next:unknown', `club:back:${id}`, `club:delete:${id}`]) {
      await press(wrong);
      expect(lastAnswer()).toBe(texts.oldButton);
    }

    await redis.del('telegram:search:42');
    await press(`club:next:${id}`);
    expect(lastAnswer()).toBe(texts.oldButton);
  });

  it('says so when Next finds nothing new', async () => {
    const id = await addClub('Zebra');
    await find('All upcoming');

    await press(`club:next:${id}`);

    expect(title()).toBe('Zebra');
    expect(lastAnswer()).toBe(texts.lastClub);
  });

  it('works again after Telegram failed', async () => {
    await addClub('Zebra');
    await say(texts.find);
    const update = pressUpdate(data('All upcoming'));
    telegram.answers = [{ status: 500 }];

    await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    await send(second, update).expect(HttpStatus.OK);

    expect(title()).toBe('Zebra');
  });

  it('asks somebody without an account to press Start', async () => {
    await resetDb(app);

    await say(texts.find);
    expect(telegram.sent[0].text).toBe(texts.startFirst);
    await press('find:all');
    expect(lastAnswer()).toBe(texts.startFirst);
  });

  it('shows names with HTML as they are', async () => {
    await addClub('<b>Zebra</b> & co');
    await find('All upcoming');

    expect(title()).toBe('<b>Zebra</b> & co');
    expect(telegram.calls.every(({ body }) => !('parse_mode' in body))).toBe(true);
  });

  describe('sample clubs script', () => {
    const run = (args: string[] = [], env = {}) => execFileSync('node', ['scripts/sample-clubs.mjs', ...args], { env: { ...process.env, ...env }, stdio: 'pipe' });

    it('adds clubs for every filter, can run again, and removes only its own', async () => {
      await addClub('Mine');
      run();
      run();
      const added = await prisma.club.count() - 1;
      expect(added).toBeGreaterThan(20);
      await app.get(CacheService).invalidate('clubs');

      for (const filter of ['All upcoming', 'This week', 'Online', 'English', 'Free seats', 'Speaking clubs', 'Games']) {
        await find(filter);
        const { length } = await allTitles();
        expect(length).toBeGreaterThan(1);
        if (filter !== 'All upcoming') expect(length).toBeLessThan(added + 1);
      }

      run(['--remove']);
      expect((await prisma.club.findMany()).map((club) => club.title)).toEqual(['Mine']);
      expect(await prisma.user.count()).toBe(2);
    });

    it('refuses a database on another computer', () => {
      expect(() => run([], { DATABASE_URL: 'postgresql://user:password@db.example.com/angama' })).toThrow(/only for a database on this computer/);
    });
  });
});
