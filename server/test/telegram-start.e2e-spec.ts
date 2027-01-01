import { HttpStatus, INestApplication } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CacheService } from '../src/cache/cache.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, pressUpdate, send, textUpdate, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Telegram start and account (e2e)', () => {
  const telegram = new FakeTelegram();
  const redis = new Redis(process.env.REDIS_URL as string);
  let app: INestApplication;
  let second: INestApplication;

  beforeAll(async () => {
    turnBotOn(await telegram.start());
    app = await createTestApp();
    second = await createTestApp();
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
    await redis.del('telegram:session:42', 'telegram:session:43');
    telegram.reset();
  });

  const say = (text: string, chatId = 42) => send(app, textUpdate(text, chatId)).expect(HttpStatus.OK);
  const press = (data: string, chatId = 42) => send(app, pressUpdate(data, chatId)).expect(HttpStatus.OK);
  const button = (text: string) => telegram.buttons.find((one) => one.text.includes(text))!.callback_data;
  const lastText = () => telegram.sent.at(-1)?.text;
  const lastAnswer = () => telegram.bodies('answerCallbackQuery').at(-1)?.text;
  const users = () => app.get(PrismaService).user.findMany({ include: { interests: { orderBy: { id: 'asc' } } } });

  const signUp = async () => {
    await say('/start');
    await press(button('English'));
    await press(button('Done'));
  };

  describe('a new user', () => {
    it('chooses interests and gets an account', async () => {
      await say('/start');
      expect(telegram.buttons.map(({ text }) => text)).toEqual([
        'English', 'Debate', 'Mafia', 'Book club', 'Public speaking', 'Board games', 'Storytelling', 'Psychology', 'Done',
      ]);

      await press(button('English'));
      await press(button('Mafia'));
      await press(button('Debate'));
      await press(button('Debate')); // changed their mind
      expect(telegram.buttons.map(({ text }) => text).slice(0, 3)).toEqual(['✅ English', 'Debate', '✅ Mafia']);
      expect(await users()).toEqual([]);

      await press(button('Done'));

      const [user, ...others] = await users();
      expect(others).toEqual([]);
      expect(user).toMatchObject({ name: 'Dana', telegramId: 42n, telegramChatId: 42n });
      expect(user.interests.map(({ name }) => name)).toEqual(['English', 'Mafia']);
      expect(lastText()).toBe(texts.welcome('Dana'));
      expect(telegram.bodies('editMessageText').at(-1)).toMatchObject({ text: texts.interestsSaved(['English', 'Mafia']) });
      expect(telegram.bodies('editMessageText').at(-1)?.reply_markup).toBeUndefined();
    });

    it('answers every button press', async () => {
      await signUp();
      await press('something:else');

      expect(telegram.bodies('answerCallbackQuery')).toHaveLength(3);
    });

    it('can read the privacy text before the account exists, and then goes on', async () => {
      await send(app, textUpdate('/start', 42, 'D')).expect(HttpStatus.OK);
      expect(lastText()).toContain('/privacy');
      await say('Dana');
      expect(lastText()).toContain('/privacy');
      await press(button('English'));

      await say('/privacy');
      expect(lastText()).toBe(texts.privacy());
      expect(await users()).toEqual([]);

      await press('interest:done');
      expect((await users())[0].interests.map(({ name }) => name)).toEqual(['English']);
      await say('/privacy');
      expect(lastText()).toBe(texts.privacy());
    });

    it('must choose at least one interest', async () => {
      await say('/start');
      await press(button('Done'));

      expect(lastAnswer()).toBe(texts.chooseInterest);
      expect(await users()).toEqual([]);
    });

    it('is asked for a name when the one from Telegram is too short', async () => {
      await send(app, textUpdate('/start', 42, 'D')).expect(HttpStatus.OK);
      expect(lastText()).toBe(texts.askName);

      await say('X');
      expect(lastText()).toBe(texts.badName);
      await say('X'.repeat(51));
      expect(lastText()).toBe(texts.badName);

      await say('  <b>Dana</b> ');
      await press(button('English'));
      await press(button('Done'));

      expect((await users())[0].name).toBe('<b>Dana</b>');
      expect(lastText()).toBe(texts.welcome('<b>Dana</b>'));
      expect(telegram.sent.every((body) => !('parse_mode' in body))).toBe(true); // plain text, so nothing to escape
    });

    it('gets a name of one line, so it cannot look like other lines of a message', async () => {
      await send(app, textUpdate('/start', 42, 'D')).expect(HttpStatus.OK);
      await say('Dana\n\n✅  Approved');
      await press(button('English'));
      await press(button('Done'));

      expect((await users())[0].name).toBe('Dana ✅ Approved');
    });

    it('sees the question again after typing instead of pressing', async () => {
      await say('/start');
      await press(button('English'));
      await say('Debate');

      expect(lastText()).toBe(texts.askInterests);
      expect(telegram.buttons[0].text).toBe('✅ English');
    });
  });

  describe('repeated and failed updates', () => {
    it('creates one user however many times Start and Done are pressed', async () => {
      await say('/start');
      await say('/start');
      await press(button('English'));
      const done = button('Done');
      await Promise.all([send(app, pressUpdate(done)).expect(HttpStatus.OK), send(second, pressUpdate(done)).expect(HttpStatus.OK)]);
      await say('/start');
      await say('/start');

      expect(await users()).toHaveLength(1);
      expect(lastText()).toBe(texts.welcomeBack('Dana'));
    });

    it('finishes the sign-up when the welcome message failed the first time', async () => {
      await say('/start');
      await press(button('English'));
      const done = pressUpdate(button('Done'));
      telegram.answers = [{}, { status: 500 }]; // the question is changed, the welcome message is not sent

      await send(app, done).expect(HttpStatus.INTERNAL_SERVER_ERROR);
      telegram.answers = [{ status: 400, body: { description: 'Bad Request: message is not modified' } }];
      await send(second, done).expect(HttpStatus.OK);

      expect(await users()).toHaveLength(1);
      expect(lastText()).toBe(texts.welcome('Dana'));
    });

    it('does not turn an interest off when the same press runs twice', async () => {
      await say('/start');
      const english = button('English');
      await press(english);
      await press(english);

      expect(telegram.buttons[0].text).toBe('✅ English');
    });

    it('goes on when Telegram no longer accepts the answer to a press', async () => {
      await say('/start');
      telegram.answers = [{}, { status: 400, body: { description: 'Bad Request: query is too old' } }];

      await press(button('English'));

      expect(telegram.buttons[0].text).toBe('✅ English');
    });
  });

  describe('the unfinished conversation', () => {
    it('continues on another server', async () => {
      await say('/start');
      await send(second, pressUpdate(button('English'))).expect(HttpStatus.OK);
      await press(button('Done'));

      expect(await users()).toHaveLength(1);
    });

    it('expires, and its buttons then say so', async () => {
      await say('/start');
      expect(await redis.ttl('telegram:session:42')).toBeGreaterThan(3500);
      expect(await redis.ttl('telegram:session:42')).toBeLessThanOrEqual(3600);

      await redis.del('telegram:session:42');
      await press(button('English'));

      expect(lastAnswer()).toBe(texts.oldButton);
    });

    it('is cleared by /cancel, and Start begins again', async () => {
      await say('/start');
      await press(button('English'));
      const done = button('Done');
      await say('/cancel');

      expect(lastText()).toBe(texts.cancelled);
      expect(await redis.exists('telegram:session:42')).toBe(0);
      await press(done);
      expect(lastAnswer()).toBe(texts.oldButton);
      expect(await users()).toEqual([]);

      await say('/start');
      expect(telegram.buttons[0].text).toBe('English');
    });

    it('is separate for every user', async () => {
      await say('/start', 42);
      await say('/start', 43);
      await press(button('English'), 42);
      await press(button('Done'), 43);

      expect(lastAnswer()).toBe(texts.chooseInterest);
    });
  });

  describe('everything else', () => {
    it('greets a known user, and can write to them again after a block', async () => {
      await signUp();
      await app.get(PrismaService).user.updateMany({ data: { name: 'Dana K', telegramBlockedAt: new Date() } });

      await say('/start');

      expect(lastText()).toBe(texts.welcomeBack('Dana K'));
      expect((await users())[0]).toMatchObject({ name: 'Dana K', telegramBlockedAt: null });
    });

    it('refuses changed button data', async () => {
      await say('/start');

      for (const data of ['interest:on:999', 'interest:on:-1', 'interest:on:99999999999999', "interest:on:1' OR 1=1", 'nonsense']) {
        await press(data);
        expect(lastAnswer()).toBe(texts.oldButton);
      }

      await press(button('Done'));
      expect(lastAnswer()).toBe(texts.chooseInterest);
    });

    it('answers /help, /cancel with nothing to cancel, and text it does not know', async () => {
      await say('/help');
      expect(lastText()).toBe(texts.help);
      await say('/cancel');
      expect(lastText()).toBe(texts.nothingToCancel);
      await say('hello');
      expect(lastText()).toBe(texts.unknown);
      await say('/nonsense');
      expect(lastText()).toBe(texts.unknown);
    });

    it('stays silent in a group', async () => {
      for (const text of ['/start', '/help', 'hello']) await send(app, textUpdate(text, -100, 'Dana', 'group')).expect(HttpStatus.OK);

      expect(telegram.calls).toEqual([]);
    });
  });

  describe('a link to a club', () => {
    const HOUR = 60 * 60 * 1000;
    const labels = () => telegram.buttons.map(({ text }) => text);
    const addClub = async (hostId?: string, hours = 24) => {
      const prisma = app.get(PrismaService);
      const host = hostId ?? (await prisma.user.create({ data: { name: 'Host' } })).id;

      return (await prisma.club.create({
        data: {
          hostId: host, title: 'Zebra', description: 'Practice together', type: 'speaking', startsAt: new Date(Date.now() + hours * HOUR),
          durationMin: 60, place: 'Online', language: 'English', seatsTotal: 5,
        },
      })).id;
    };

    it('shows the club to somebody with an account, with Apply', async () => {
      await signUp();
      await say(`/start club_${await addClub()}`);

      expect(lastText()).toMatch(/^Zebra\n/);
      expect(labels()).toEqual([texts.apply, texts.share, texts.toMyClubs]);
    });

    it('is remembered while a new user signs up, on any server, and with a name that does not fit', async () => {
      const id = await addClub();
      await send(app, textUpdate(`/start club_${id}`, 42, 'D')).expect(HttpStatus.OK);
      expect(lastText()).toBe(texts.askName);
      await send(second, textUpdate('Dana')).expect(HttpStatus.OK);
      await say('what?'); // asks again
      await press(button('English'));
      const done = pressUpdate(button('Done'));
      await send(second, done).expect(HttpStatus.OK);

      const [welcome, club] = telegram.sent.slice(-2);
      expect(welcome.text).toBe(texts.welcome('Dana'));
      expect(club.text).toMatch(/^Zebra\n/);
      expect(labels()).toContain(texts.apply);

      const count = telegram.calls.length;
      await send(app, done).expect(HttpStatus.OK);
      expect(telegram.calls).toHaveLength(count);
    });

    it('shows the host their own buttons', async () => {
      await signUp();
      const [user] = await users();
      await say(`/start club_${await addClub(user.id)}`);

      expect(labels()).toContain(texts.closeClub);
    });

    it('cannot be shared or joined any more after the start', async () => {
      await signUp();
      await say(`/start club_${await addClub(undefined, -1)}`);

      expect(labels()).toEqual([texts.toMyClubs]);
    });

    it('says that the club was closed', async () => {
      await signUp();
      const id = await addClub();
      await app.get(PrismaService).club.delete({ where: { id } });
      await say(`/start club_${id}`);

      expect(lastText()).toBe(texts.clubDeleted);
    });

    it.each(['club_', 'club_%00', `club_${'a'.repeat(3000)}`, 'something'])('is ignored when it is broken: %.20s', async (payload) => {
      await signUp();
      await say(`/start ${payload}`);

      expect(lastText()).toBe(texts.welcomeBack('Dana'));
    });
  });
});
