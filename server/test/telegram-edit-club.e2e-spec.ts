import { HttpStatus, INestApplication } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CacheService } from '../src/cache/cache.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { formatDate } from '../src/telegram/format-club.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, pressUpdate, send, textUpdate, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const HOUR = 60 * 60 * 1000;
const YEAR = new Date().getFullYear() + 1;
const STARTS_AT = new Date(`${YEAR}-11-26T14:00:00.000Z`); // 19:00 in Almaty

// Without RabbitMQ the server sends the messages itself, so the whole way is tested here.
describe('Telegram edit a club (e2e)', () => {
  const telegram = new FakeTelegram();
  const redis = new Redis(process.env.REDIS_URL as string);
  let app: INestApplication;
  let second: INestApplication;
  let prisma: PrismaService;
  let clubId: string;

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
  const join = async (chatId: number, status: 'pending' | 'approved' | 'declined') => {
    const { id } = await addUser(chatId, `Guest ${chatId}`);
    await prisma.application.create({ data: { userId: id, clubId, message: '', status } });
  };

  beforeEach(async () => {
    await resetDb(app);
    await redis.del('telegram:session:42', 'telegram:session:43');
    const { id: hostId } = await addUser(42, 'Dana');
    ({ id: clubId } = await prisma.club.create({
      data: {
        hostId, title: 'Zebra', description: 'Practice together', type: 'speaking', startsAt: STARTS_AT,
        durationMin: 60, place: 'Online', language: 'English', seatsTotal: 5, interests: { connect: [{ id: 1 }] },
      },
    }));
    telegram.reset();
  });

  const press = (data: string, chatId = 42, server = app) => send(server, pressUpdate(data, chatId)).expect(HttpStatus.OK);
  const say = (text: string) => send(app, textUpdate(text)).expect(HttpStatus.OK);
  const labels = () => telegram.buttons.map(({ text }) => text);
  const data = (label: string) => telegram.buttons.find(({ text }) => text === label)!.callback_data;
  const toHost = () => telegram.calls.findLast(({ method, body }) => method !== 'answerCallbackQuery' && body.chat_id === 42)?.body.text ?? '';
  const toldTo = (chatId: number) => telegram.sent.filter((body) => body.chat_id === chatId).map(({ text }) => text);
  const lastAnswer = () => telegram.bodies('answerCallbackQuery').at(-1)?.text;
  const club = () => prisma.club.findUniqueOrThrow({ where: { id: clubId } });
  const plan = (date: Date, minutes: number, place: string, language: string) =>
    [texts.clubChanged('Zebra'), '', `${formatDate(date)} · ${minutes} min`, `Place: ${place}`, `Language: ${language}`].join('\n');

  it('changes the name from the club, without telling the guests, and others find it', async () => {
    await join(43, 'approved');
    await press(`mine:open:${clubId}`);
    await press(data(texts.edit));
    expect(toHost()).toContain(`${texts.editClub}\n\nZebra`);
    expect(labels()).toEqual([...Object.values(texts.editFields), texts.toClub]);

    await press(data(texts.editFields.title));
    expect(toHost()).toBe(texts.hostQuestions.title());
    expect(labels()).toEqual([texts.cancel]);
    await say('ab');
    expect(toHost()).toContain(texts.hostProblems.title);
    await say('Giraffe');

    expect(toHost()).toContain(`${texts.clubSaved}\n\nGiraffe`);
    expect(labels()).toContain(texts.editFields.title);
    expect(await redis.exists('telegram:session:42')).toBe(0);
    expect(await prisma.$queryRaw`SELECT 1 AS found FROM "Club" WHERE "searchText" LIKE '%Giraffe%'`).toHaveLength(1);
    expect(toldTo(43)).toEqual([]);
  });

  it('changes every field, and nothing else', async () => {
    const before = await club();
    const change = async (field: keyof typeof texts.editFields, answer: () => Promise<unknown>) => {
      await press(`edit:${field}:${clubId}`);
      await answer();
      expect(toHost()).toContain(texts.clubSaved);
    };

    await change('type', () => press(data(texts.clubType.game)));
    await change('description', () => say('We play and\nexplain the rules'));
    await change('durationMin', () => press(data('90 min')));
    await change('language', () => press(data('Russian')));
    await change('place', () => say('Abay Avenue 10'));
    await change('seatsTotal', () => say('12'));
    await change('day', () => say(`27 Nov ${YEAR} 20:00`));

    expect(await club()).toEqual({
      ...before, type: 'game', description: 'We play and\nexplain the rules', durationMin: 90, language: 'Russian', place: 'Abay Avenue 10', seatsTotal: 12,
      startsAt: new Date(`${YEAR}-11-27T15:00:00.000Z`),
    });
  });

  it('changes the interests, starting from the current ones, and keeps at least one', async () => {
    const interests = async () => (await prisma.club.findUniqueOrThrow({ where: { id: clubId }, include: { interests: { orderBy: { id: 'asc' } } } })).interests.map(({ name }) => name);
    await join(43, 'approved');
    await press(`edit:interestIds:${clubId}`);
    expect(toHost()).toBe(texts.hostQuestions.interestIds());
    await press(data('✅ English'));
    await press(data(texts.done));
    expect(toHost()).toBe(`${texts.chooseInterest}\n\n${texts.hostQuestions.interestIds()}`);
    expect(await interests()).toEqual(['English']);

    await press(data('Debate'));
    await press(data('Mafia'), 42, second);
    await press(data(texts.done));

    expect(toHost()).toContain(texts.clubSaved);
    expect(toHost()).toContain('Interests: Debate, Mafia');
    expect(await interests()).toEqual(['Debate', 'Mafia']);
    expect(toldTo(43)).toEqual([]);
  });

  it('asks for the time after the day, and tells members and people who wait once', async () => {
    await join(43, 'approved');
    await join(44, 'pending');
    await join(45, 'declined');
    await press(`edit:day:${clubId}`);
    await press(data(labels()[1])); // tomorrow
    expect(toHost()).toBe(texts.hostQuestions.startsAt());
    expect((await club()).startsAt).toEqual(STARTS_AT);

    const time = data('19:00');
    const session = await redis.get('telegram:session:42');
    await press(time);
    await redis.set('telegram:session:42', session!); // as if Telegram failed after the change was saved
    await press(time, 42, second);
    expect(toHost()).toContain(texts.clubSaved);
    await press(time);
    expect(lastAnswer()).toBe(texts.oldButton);

    const { startsAt } = await club();
    expect(startsAt.getTime()).toBeLessThan(Date.now() + 48 * HOUR);
    const told = plan(startsAt, 60, 'Online', 'English');
    await vi.waitFor(() => expect([toldTo(43), toldTo(44)]).toEqual([[told], [told]]));
    expect(toldTo(45)).toEqual([]);
  });

  it('tells nobody when the answer is the same as before', async () => {
    await join(43, 'approved');
    await press(`edit:place:${clubId}`);
    await press(data('Online'));
    expect(toHost()).toContain(texts.clubSaved);
    await press(`edit:place:${clubId}`);
    await say('Abay Avenue 10');

    await vi.waitFor(() => expect(toldTo(43)).toEqual([plan(STARTS_AT, 60, 'Abay Avenue 10', 'English')]));
  });

  it('keeps a seat for everybody who is coming', async () => {
    for (const chatId of [43, 44, 45]) await join(chatId, 'approved');
    await press(`edit:seatsTotal:${clubId}`);
    await say('2');
    expect(toHost()).toBe(`${texts.tooFewSeats(3)}\n\n${texts.hostQuestions.seatsTotal()}`);
    await say('3');

    expect(toHost()).toContain('No free seats');
    expect((await club()).seatsTotal).toBe(3);
  });

  it('refuses a past date and a photo, and can be cancelled', async () => {
    await press(`edit:day:${clubId}`);
    await say('26 Nov 2020 19:00');
    expect(toHost()).toContain(texts.dateInPast);
    const photo = textUpdate('x');
    await send(app, { ...photo, message: { ...photo.message, text: undefined } }).expect(HttpStatus.OK);
    expect(toHost()).toContain(texts.onlyText);
    await press(data(texts.cancel));
    expect(toHost()).toContain(texts.editClub);

    await say(`27 Nov ${YEAR} 20:00`);
    expect(toHost()).toBe(texts.unknown);
    expect((await club()).startsAt).toEqual(STARTS_AT);
  });

  it('leaves the question when the user presses a menu button', async () => {
    await press(`edit:title:${clubId}`);
    await say(texts.profile);
    await say('Giraffe');

    expect(toHost()).toBe(texts.unknown);
    expect((await club()).title).toBe('Zebra');
  });

  it('is not possible after the start, also when it started during the question', async () => {
    await press(`edit:title:${clubId}`);
    await prisma.club.update({ where: { id: clubId }, data: { startsAt: new Date(Date.now() - 60_000) } });
    await say('Giraffe');
    expect(toHost()).toBe(texts.clubStarted);
    expect((await club()).title).toBe('Zebra');

    await press(data(texts.toClub));
    expect(labels()).not.toContain(texts.edit);
    await press(`edit:title:${clubId}`);
    expect(toHost()).toBe(texts.clubStarted);
  });

  it('says so when the club was closed during the question', async () => {
    await press(`edit:title:${clubId}`);
    await prisma.club.delete({ where: { id: clubId } });
    await say('Giraffe');

    expect(toHost()).toBe(texts.notHosting);
    expect(await redis.exists('telegram:session:42')).toBe(0);
  });

  it('lets only the host do it', async () => {
    await join(43, 'approved');
    await press(`mine:open:${clubId}`, 43);
    expect(labels()).not.toContain(texts.edit);

    for (const action of ['menu', 'title']) {
      await press(`edit:${action}:${clubId}`, 43);
      expect(telegram.bodies('editMessageText').at(-1)?.text).toBe(texts.notHosting);
    }
    await press(`edit:menu:${clubId}`, 999);
    expect(lastAnswer()).toBe(texts.startFirst);
    await press('set:place:Online');
    expect(lastAnswer()).toBe(texts.oldButton);
  });

  it('keeps the buttons within the 64 bytes of Telegram', async () => {
    await press(`edit:menu:${clubId}`);

    expect(Math.max(...telegram.buttons.map((button) => Buffer.byteLength(button.callback_data)))).toBeLessThanOrEqual(64);
  });
});
