import { HttpStatus, INestApplication } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { Redis } from 'ioredis';
import { execFileSync } from 'node:child_process';
import { CacheService } from '../src/cache/cache.service.js';
import { EditClubCommand } from '../src/clubs/commands/edit-club.command.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { findClubs } from './actions.js';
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
    await redis.del('telegram:session:42', 'telegram:search:42', 'telegram:filters:42');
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

  const on = (label: string) => `✅ ${label}`;
  const FILTERS = ['This week', 'Online', 'English', 'Free seats', 'Speaking clubs', 'Games'];

  const find = async (...filters: string[]) => {
    await say(texts.find);
    for (const filter of filters) await press(data(filter));
    await press(data(texts.showClubs));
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
    expect(labels()).toEqual([...FILTERS, texts.filterInterests, texts.searchText, texts.showClubs]);

    await press(data(texts.showClubs));

    expect(title()).toBe('Zebra');
    expect(shown()).toContain('Organizer: Host of Zebra');
    expect(labels()).toEqual([texts.apply, texts.share, texts.changeFilter]);
    expect(telegram.sent).toHaveLength(1);

    await press(data(texts.changeFilter));
    expect(labels()).toContain('This week');
  });

  it.each([
    [[], ['Fits', 'Other']],
    [['This week'], ['Fits']],
    [['Online'], ['Fits']],
    [['English'], ['Fits']],
    [['Free seats'], ['Fits']],
    [['Speaking clubs'], ['Fits']],
    [['Games'], ['Other']],
    [['This week', 'Online', 'English', 'Free seats', 'Speaking clubs'], ['Fits']],
  ])('filters %j find the right clubs', async (filters, expected) => {
    await addClub('Fits');
    await addClub('Other', { startsAt: new Date(Date.now() + 8 * DAY), place: 'Library', language: 'Kazakh', type: 'game' }, 2);
    await addClub('Past', { startsAt: new Date(Date.now() - HOUR) });

    await find(...filters);

    expect(await allTitles()).toEqual(expected);
  });

  it('says that nothing was found, and lets the user change the filter', async () => {
    await find('Games');

    expect(shown()).toBe('No clubs match: Games.');
    expect(labels()).toEqual([texts.changeFilter]);

    await press(data(texts.changeFilter));
    expect(labels()).toContain(on('Games'));

    await press(data(on('Games')));
    await press(data(texts.showClubs));
    expect(shown()).toBe('There are no upcoming clubs yet.');
  });

  it('shows only clubs that fit every chosen filter, also on the next page', async () => {
    await addClub('Library', { place: 'Library' });
    await addClub('Full', {}, 2);
    await addClub('Kazakh', { language: 'Kazakh' });
    const names = Array.from({ length: 22 }, (_, i) => `Club ${i + 1}`);
    for (const [i, name] of names.entries()) await addClub(name, { startsAt: new Date(Date.now() + DAY + i * HOUR) });

    await find('Free seats', 'Online', 'English');

    expect(await allTitles()).toEqual(names);
  });

  it('marks what is chosen, on any server, and only one kind of club', async () => {
    await say(texts.find);
    await press(data('Online'));
    await press(data('Games'), second);
    expect(labels().slice(0, 6)).toEqual(['This week', on('Online'), 'English', 'Free seats', 'Speaking clubs', on('Games')]);

    await press(data('Speaking clubs'));
    expect(labels().slice(0, 6)).toEqual(['This week', on('Online'), 'English', 'Free seats', on('Speaking clubs'), 'Games']);

    await press(data(on('Online')));
    expect(labels().slice(0, 6)).toEqual(['This week', 'Online', 'English', 'Free seats', on('Speaking clubs'), 'Games']);
    expect(telegram.sent).toHaveLength(1);
  });

  it('does not switch back when a filter is pressed twice', async () => {
    await say(texts.find);
    const online = data('Online');

    await Promise.all([press(online), press(online, second)]);

    expect(labels()).toContain(on('Online'));
  });

  it('keeps the filters for Change filter, and starts empty from the menu', async () => {
    await addClub('Zebra');
    await find('Online', 'English');

    await press(data(texts.changeFilter));
    expect(labels().filter((label) => label.startsWith('✅'))).toEqual([on('Online'), on('English')]);

    await say(texts.find);
    expect(labels().filter((label) => label.startsWith('✅'))).toEqual([]);
  });

  it('refuses the buttons of an older filter menu', async () => {
    await say(texts.find);
    const old = [data('Online'), data(texts.filterInterests), data(texts.searchText), data(texts.showClubs)];
    await say(texts.find);

    for (const button of old) {
      await press(button);
      expect(lastAnswer()).toBe(texts.oldButton);
    }
  });

  describe('interests', () => {
    const about = (...ids: number[]) => ({ interests: { connect: ids.map((id) => ({ id })) } });
    const choose = async (...names: string[]) => {
      await press(data(texts.filterInterests));
      for (const name of names) await press(data(name));
      await press(data(texts.done));
    };

    beforeEach(async () => {
      await addClub('Debate club', about(2));
      await addClub('Mafia club', { ...about(2, 3), type: 'game', startsAt: new Date(Date.now() + 2 * DAY) });
      await addClub('English club', { ...about(1), startsAt: new Date(Date.now() + 3 * DAY) });
      await addClub('Old club', { startsAt: new Date(Date.now() + 4 * DAY) }); // from before clubs had interests
    });

    it.each([
      [['Mafia'], ['Mafia club']],
      [['Mafia', 'Debate'], ['Debate club', 'Mafia club']], // at least one of them, and every club once
      [['English', 'Mafia'], ['Mafia club', 'English club']],
      [[], ['Debate club', 'Mafia club', 'English club', 'Old club']],
    ])('shows clubs about %j', async (names, expected) => {
      await say(texts.find);
      await choose(...names);
      await press(data(texts.showClubs));

      expect(await allTitles()).toEqual(expected);
    });

    it('works together with the filters and the text, and is kept for Change filter', async () => {
      await say(texts.find);
      await press(data('Games'));
      await choose('Mafia', 'Debate');
      expect(shown()).toBe(`${texts.chooseFilter}\n\nInterests: Debate, Mafia`);
      expect(labels()).toContain(on('Games'));

      await press(data(texts.showClubs));
      expect(await allTitles()).toEqual(['Mafia club']);

      await press(data(texts.changeFilter));
      await press(data(texts.searchText));
      await say('chess');
      expect(telegram.sent.at(-1)!.text).toBe('No clubs match: Games, about Debate or Mafia, “chess”.');

      await press(data(texts.changeFilter));
      expect(shown()).toBe(`${texts.chooseFilter}\n\nInterests: Debate, Mafia\nText: chess`);

      await say(texts.find);
      expect(telegram.sent.at(-1)!.text).toBe(texts.chooseFilter);
    });

    it('marks what is chosen, on any server, and can take it back', async () => {
      await say(texts.find);
      await press(data(texts.filterInterests));
      expect(shown()).toBe(texts.askFilterInterests);
      const mafia = data('Mafia');

      await press(mafia);
      await press(mafia, second);
      expect(labels().filter((label) => label.startsWith('✅'))).toEqual([on('Mafia')]);

      await press(data(on('Mafia')));
      await press(data(texts.done));
      expect(shown()).toBe(texts.chooseFilter);
    });

    it('finds a club by its new interests', async () => {
      const { id, hostId } = await prisma.club.findFirstOrThrow({ where: { title: 'English club' } });
      const find = async () => (await findClubs(app, hostId, { interestIds: [5] })).items.map((club) => club.title);
      expect(await find()).toEqual([]);

      await app.get(CommandBus).execute(new EditClubCommand(id, hostId, { interestIds: [5] }));

      expect(await find()).toEqual(['English club']);
    });
  });

  describe('search by text', () => {
    const ask = async (...filters: string[]) => {
      await say(texts.find);
      for (const filter of filters) await press(data(filter));
      await press(data(texts.searchText));
    };
    const sentTitle = () => telegram.sent.at(-1)!.text!.split('\n')[0];

    it('shows the clubs with this text, and goes on with Next', async () => {
      await addClub('Mafia night');
      await addClub('Chess');
      await addClub('Big mafia', { startsAt: new Date(Date.now() + 2 * DAY) });

      await ask();
      expect(shown()).toBe(texts.askSearch);
      await say('  MAFIA ');

      expect(sentTitle()).toBe('Mafia night');
      expect(labels()).toEqual([texts.apply, texts.share, texts.next, texts.changeFilter]);
      await press(data(texts.next));
      expect(title()).toBe('Big mafia');
      expect(labels()).not.toContain(texts.next);
      expect(await redis.exists('telegram:session:42')).toBe(0);
    });

    it('works together with the filters, in both orders', async () => {
      await addClub('Mafia in a cafe', { place: 'Cafe' });
      await addClub('Mafia online', { startsAt: new Date(Date.now() + 2 * DAY) });

      await ask('Online');
      await say('mafia');
      expect(sentTitle()).toBe('Mafia online');
      expect(labels()).not.toContain(texts.next);

      await press(data(texts.changeFilter));
      expect(shown()).toBe(`${texts.chooseFilter}\n\nText: mafia`);
      await press(data(on('Online')));
      await press(data(texts.showClubs));
      expect(await allTitles()).toEqual(['Mafia in a cafe', 'Mafia online']);
    });

    it('can change and remove the text', async () => {
      await addClub('Zebra');
      await ask();
      await say('chess');
      expect(telegram.sent.at(-1)!.text).toBe('No clubs match: “chess”.');

      await press(data(texts.changeFilter));
      await press(data(texts.searchText));
      await say('zeb');
      expect(sentTitle()).toBe('Zebra');

      await press(data(texts.changeFilter));
      await press(data(texts.clearText));
      expect(shown()).toBe(texts.chooseFilter);
      expect(labels()).not.toContain(texts.clearText);
    });

    it('goes back to the filters with Cancel, and then text is not a search any more', async () => {
      await ask('Online');
      await press(data(texts.cancel));
      expect(labels()).toContain(on('Online'));

      await say('mafia');
      expect(telegram.sent.at(-1)!.text).toBe(texts.unknown);
    });

    it.each(['a', 'a'.repeat(51), ' \n '])('asks again after %j', async (text) => {
      await addClub('Zebra');
      await ask();
      await say(text);
      expect(telegram.sent.at(-1)!.text).toBe(`${texts.badSearch}\n\n${texts.askSearch}`);

      await say('zebra');
      expect(sentTitle()).toBe('Zebra');
    });

    it('asks again after a photo', async () => {
      await ask();
      const photo = textUpdate('x');
      await send(app, { ...photo, message: { ...photo.message, text: undefined } }).expect(HttpStatus.OK);

      expect(telegram.sent.at(-1)!.text).toBe(`${texts.onlyText}\n\n${texts.askSearch}`);
    });

    it.each([texts.myClubs, '/help'])('does not search for %s', async (button) => {
      await ask();
      await say(button);

      expect(telegram.sent.at(-1)!.text).toBe(button === '/help' ? texts.help : texts.noMyClubs);
    });

    it('works again after Telegram failed', async () => {
      await addClub('Zebra');
      await ask();
      const update = textUpdate('zebra');
      telegram.answers = [{ status: 500 }];

      await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
      await send(second, update).expect(HttpStatus.OK);

      expect(sentTitle()).toBe('Zebra');
    });
  });

  it('goes forward past one page of the search, and back, on any server', async () => {
    const names = Array.from({ length: 23 }, (_, i) => `Club ${i + 1}`);
    for (const [i, name] of names.entries()) await addClub(name, { startsAt: new Date(Date.now() + DAY + i * HOUR) });

    await find();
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
    await find();
    const next = data(texts.next);

    await Promise.all([press(next), press(next, second)]);

    expect(title()).toBe('B');
  });

  it('shows fresh seats, and no Apply button on a full club', async () => {
    const id = await addClub('Zebra', { seatsTotal: 1 });
    await addClub('Next one', { startsAt: new Date(Date.now() + 2 * DAY) });
    await find();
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
    await find();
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
    await find();

    const menuId = (await redis.get('telegram:filters:42').then((saved) => JSON.parse(saved!))).id;

    for (const wrong of ['find:all', `find:nonsense:${menuId}`, `find:on:${menuId}:constructor`, `find:on:${menuId}`, `find:interest:${menuId}:on:999`, `find:interest:${menuId}:nonsense`, `find:interest:1:done`, 'club:next:unknown', `club:back:${id}`, `club:delete:${id}`]) {
      await press(wrong);
      expect(lastAnswer()).toBe(texts.oldButton);
    }

    await redis.del('telegram:search:42');
    await press(`club:next:${id}`);
    expect(lastAnswer()).toBe(texts.oldButton);
  });

  it('says so when Next finds nothing new', async () => {
    const id = await addClub('Zebra');
    await find();

    await press(`club:next:${id}`);

    expect(title()).toBe('Zebra');
    expect(lastAnswer()).toBe(texts.lastClub);
  });

  it('works again after Telegram failed', async () => {
    await addClub('Zebra');
    await say(texts.find);
    const update = pressUpdate(data(texts.showClubs));
    telegram.answers = [{ status: 500 }];

    await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    await send(second, update).expect(HttpStatus.OK);

    expect(title()).toBe('Zebra');
  });

  it('asks somebody without an account to press Start', async () => {
    await resetDb(app);

    await say(texts.find);
    expect(telegram.sent[0].text).toBe(texts.startFirst);
    await press('find:menu');
    expect(lastAnswer()).toBe(texts.startFirst);
  });

  it('shows names with HTML as they are', async () => {
    await addClub('<b>Zebra</b> & co');
    await find();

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
      expect(await prisma.club.count({ where: { id: { startsWith: 'sample-' }, interests: { none: {} } } })).toBe(0);
      expect(await prisma.user.count({ where: { id: { startsWith: 'sample-' }, interests: { none: {} } } })).toBe(0);
      await app.get(CacheService).invalidate('clubs');

      for (const filters of [[], ...FILTERS.map((filter) => [filter])]) {
        await find(...filters);
        const { length } = await allTitles();
        expect(length).toBeGreaterThan(1);
        if (filters.length) expect(length).toBeLessThan(added + 1);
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
