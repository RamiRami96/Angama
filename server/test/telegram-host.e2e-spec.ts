import { HttpStatus, INestApplication } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CacheService } from '../src/cache/cache.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, pressUpdate, send, textUpdate, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const DATE = '15 Jan 2030 19:00';
const STARTS_AT = new Date('2030-01-15T14:00:00.000Z');

describe('Telegram host a club (e2e)', () => {
  const telegram = new FakeTelegram();
  const redis = new Redis(process.env.REDIS_URL as string);
  let app: INestApplication;
  let second: INestApplication;
  let prisma: PrismaService;
  let userId: string;

  beforeAll(async () => {
    turnBotOn(await telegram.start());
    vi.stubEnv('RABBITMQ_URL', '');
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

  const addUser = (chatId: number, name: string) => app.get(TelegramUsers).create({ telegramId: chatId, chatId, name, interestIds: [1] });

  beforeEach(async () => {
    await resetDb(app);
    await redis.del('telegram:session:42', 'telegram:session:43');
    ({ id: userId } = await addUser(42, 'Dana'));
    telegram.reset();
  });

  const press = (data: string, server = app) => send(server, pressUpdate(data)).expect(HttpStatus.OK);
  const say = (text: string, server = app) => send(server, textUpdate(text)).expect(HttpStatus.OK);
  const labels = () => telegram.buttons.map(({ text }) => text);
  const data = (label: string) => telegram.buttons.find(({ text }) => text === label)!.callback_data;
  const shown = () => telegram.calls.findLast(({ method }) => method !== 'answerCallbackQuery')?.body.text ?? '';
  const lastAnswer = () => telegram.bodies('answerCallbackQuery').at(-1)?.text;
  const clubs = () => prisma.club.findMany();

  const chooseInterests = async () => {
    for (const choice of ['on:3', 'on:1', 'done']) await press(`host:interestIds:${choice}`);
  };
  const interestsOf = async () => (await prisma.club.findFirstOrThrow({ include: { interests: { orderBy: { id: 'asc' } } } })).interests.map(({ name }) => name);

  // Answers every question up to the summary.
  const fillIn = async (title = 'Zebra') => {
    await say(texts.host);
    await say(title);
    await press('host:type:game');
    await say('We play and explain the rules');
    await chooseInterests();
    await say(DATE);
    await press('host:durationMin:90');
    await press('host:language:English');
    await press('host:place:Online');
    await say('12');
  };

  const hostClub = (hostId: string, title: string) => prisma.club.create({
    data: { hostId, title, description: 'Practice together', type: 'speaking', startsAt: STARTS_AT, durationMin: 60, place: 'Online', language: 'English', seatsTotal: 5 },
  });

  it('asks step by step, shows a summary, and the published club is found by others', async () => {
    await say(texts.host);
    expect(shown()).toMatch(/^Step 1 of 9\n/);
    await say('Zebra', second); // another server continues
    expect(shown()).toMatch(/^Step 2 of 9\n/);
    await press(data(texts.clubType.game));
    expect(shown()).toMatch(/^Step 3 of 9\n/);
    await say('We play and explain the rules');
    expect(shown()).toMatch(/^Step 4 of 9\n/);
    await press(data('Mafia'));
    await press(data('Debate'), second); // another server keeps the choice
    expect(labels()).toContain('✅ Mafia');
    await press(data('✅ Debate'));
    await press(data('Board games'));
    await press(data(texts.done));
    expect(shown()).toMatch(/^Step 5 of 9\n/);
    expect(shown()).toContain('Almaty time');
    const day = telegram.buttons[1]; // tomorrow
    await press(day.callback_data);
    expect(shown()).toMatch(/^Step 5 of 9\n/);
    await press(data('19:00'));
    expect(shown()).toMatch(/^Step 6 of 9\n/);
    await press(data('90 min'));
    expect(shown()).toMatch(/^Step 7 of 9\n/);
    await press(data('Russian'));
    expect(shown()).toMatch(/^Step 8 of 9\n/);
    await press(data('Online'));
    expect(shown()).toMatch(/^Step 9 of 9\n/);
    await press(data('10'));

    expect(labels()).toEqual([texts.publish, texts.startOver, texts.cancel]);
    for (const part of ['Zebra', 'Game · Russian', 'Interests: Mafia, Board games', `${day.text}`, '19:00 (Almaty time) · 90 min', 'Online', 'Organizer: Dana', '10 of 10', 'We play and explain the rules']) {
      expect(shown()).toContain(part);
    }
    expect(await clubs()).toEqual([]);

    await press(data(texts.publish));
    expect(shown()).toContain(texts.published);
    expect(labels()).toEqual([texts.waiting(0), texts.coming(0), texts.share, texts.edit, texts.closeClub, texts.toMyClubs]);
    expect(await clubs()).toEqual([expect.objectContaining({ hostId: userId, title: 'Zebra', type: 'game', durationMin: 90, language: 'Russian', place: 'Online', seatsTotal: 10 })]);
    expect(shown()).toContain('Interests: Mafia, Board games');
    expect(await interestsOf()).toEqual(['Mafia', 'Board games']);
    expect(await redis.exists('telegram:session:42')).toBe(0);

    await addUser(43, 'Mira');
    await send(app, textUpdate(texts.find, 43)).expect(HttpStatus.OK);
    await send(app, pressUpdate(telegram.buttons.at(-1)!.callback_data, 43)).expect(HttpStatus.OK);
    expect(shown()).toContain('Zebra');
    expect(shown()).toContain('Interests: Mafia, Board games');
  });

  it('stores a typed date in UTC', async () => {
    await fillIn();
    await press(data(texts.publish));

    expect(await clubs()).toEqual([expect.objectContaining({ startsAt: STARTS_AT, seatsTotal: 12 })]);
  });

  it('asks again after a wrong answer and keeps the right ones', async () => {
    await say(texts.host);
    await say('ab');
    expect(shown()).toMatch(new RegExp(`^${texts.hostProblems.title}\n\nStep 1 of 9`));
    await say('Zebra');
    await say('party');
    expect(shown()).toContain('Step 2 of 9');
    await press('host:type:speaking');
    await say('We talk about everything');
    await press('host:interestIds:done'); // none chosen
    expect(shown()).toMatch(new RegExp(`^${texts.chooseInterest}\n\nStep 4 of 9`));
    await press('host:interestIds:on:1');
    for (const wrong of [() => say('Chess'), () => press('host:interestIds:on:99')]) {
      await wrong();
      expect(shown()).toMatch(new RegExp(`^${texts.hostProblems.interestIds}\n\nStep 4 of 9`));
      expect(labels()).toContain('✅ English'); // the choice is kept
    }
    await press('host:interestIds:done');
    for (const wrong of ['tomorrow', '31 Feb 2030', '15 Jan 2020 19:00', '26 Nov']) {
      await say(wrong);
      expect(shown()).toContain('Step 5 of 9');
    }
    await say(DATE);
    await press('host:durationMin:60');
    await press('host:language:English');
    await say('Abay 10');
    for (const wrong of ['1', '31', '2.5', 'ten']) {
      await say(wrong);
      expect(shown()).toMatch(new RegExp(`^${texts.hostProblems.seatsTotal}\n\nStep 9 of 9`));
    }
    await say('30');
    expect(shown()).toContain('30 of 30');
  });

  it('asks again when the message is not text', async () => {
    await say(texts.host);
    const { message, ...update } = textUpdate('x');
    await send(app, { ...update, message: { ...message, text: undefined, sticker: {} } }).expect(HttpStatus.OK);

    expect(shown()).toMatch(new RegExp(`^${texts.onlyText}\n\nStep 1 of 9`));
  });

  it('does not take a changed or old button as an answer', async () => {
    await say(texts.host);
    await press('host:seatsTotal:10'); // a question that was not asked yet
    expect(lastAnswer()).toBe(texts.oldButton);
    await press('host:publish:1');
    expect(lastAnswer()).toBe(texts.oldButton);
    await say('Zebra');
    await press('host:type:party');
    expect(shown()).toContain('Step 2 of 9');
    await press('host:type:game');
    await press('host:type:speaking'); // answered already
    expect(lastAnswer()).toBe(texts.oldButton);
    expect(shown()).toContain('Step 3 of 9');
  });

  it('creates one club from two presses, on two servers', async () => {
    await fillIn();
    const publish = data(texts.publish);
    await Promise.all([press(publish), press(publish, second)]);

    expect(await clubs()).toHaveLength(1);
    expect(shown()).toContain('Zebra');
    expect(shown()).toContain(texts.alreadyHosting);
  });

  it('shows the club when Telegram failed after it was created', async () => {
    await fillIn();
    const update = pressUpdate(data(texts.publish));
    telegram.answers = [{ status: 500 }];
    await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    await send(second, update).expect(HttpStatus.OK);

    expect(await clubs()).toHaveLength(1);
    expect(shown()).toContain('Zebra');
    expect(await redis.exists('telegram:session:42')).toBe(0);
  });

  it('repeats a question that Telegram did not take', async () => {
    await say(texts.host);
    const update = textUpdate('Zebra');
    telegram.answers = [{ status: 500 }];
    await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    await send(app, update).expect(HttpStatus.OK);

    expect(shown()).toContain('Step 2 of 9');
  });

  it('refuses a second club, before the questions and at the end', async () => {
    await fillIn('Second');
    const publish = data(texts.publish);
    await hostClub(userId, 'First'); // for example, in another chat window
    await press(publish);

    expect(shown()).toContain(texts.alreadyHosting);
    expect(shown()).toContain('First');
    expect((await clubs()).map(({ title }) => title)).toEqual(['First']);

    await say(texts.host);
    expect(shown()).toContain(texts.alreadyHosting);
    expect(await redis.exists('telegram:session:42')).toBe(0);
  });

  it('asks for a new date when the old one has passed before Publish', async () => {
    await fillIn();
    const publish = data(texts.publish);
    const session = JSON.parse((await redis.get('telegram:session:42'))!);
    session.draft.startsAt = '2020-01-15T14:00:00.000Z';
    await redis.set('telegram:session:42', JSON.stringify(session));
    await press(publish);

    expect(shown()).toMatch(new RegExp(`^${texts.dateInPast}\n\nStep 5 of 9`));
    expect(await clubs()).toEqual([]);

    await say(DATE); // the other answers are still there
    expect(labels()).toContain(texts.publish);
    await press(data(texts.publish));
    expect(await clubs()).toHaveLength(1);
  });

  it('starts again, and the buttons of the old summary do nothing', async () => {
    await fillIn('Old');
    const old = data(texts.publish);
    await press(data(texts.startOver));
    expect(shown()).toContain('Step 1 of 9');
    await fillIn('New');
    await press(old);
    expect(lastAnswer()).toBe(texts.oldButton);
    expect(await clubs()).toEqual([]);

    await press(data(texts.publish));
    expect(await clubs()).toEqual([expect.objectContaining({ title: 'New' })]);
  });

  it('cancels', async () => {
    await fillIn();
    const publish = data(texts.publish);
    await press(data(texts.cancel));
    expect(shown()).toBe(texts.cancelled);
    await press(publish);

    expect(lastAnswer()).toBe(texts.oldButton);
    expect(await clubs()).toEqual([]);
  });

  it.each([
    ['find', texts.chooseFilter],
    ['myClubs', texts.noMyClubs],
    ['profile', 'City: not set'],
  ] as const)('leaves the questions when the menu button "%s" is pressed', async (button, expected) => {
    await say(texts.host);
    await say(texts[button]);

    expect(shown()).toContain(expected);
    expect(await redis.exists('telegram:session:42')).toBe(0);
  });

  it('starts from the menu in the middle of another question', async () => {
    await press('me:city');
    await say(texts.host);

    expect(shown()).toContain('Step 1 of 9');
    expect(await prisma.user.findUnique({ where: { id: userId } })).toMatchObject({ city: '' });
  });

  it('asks a stranger to start first', async () => {
    await send(app, textUpdate(texts.host, 43)).expect(HttpStatus.OK);
    expect(shown()).toBe(texts.startFirst);
  });
});
