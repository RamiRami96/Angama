import { HttpStatus, INestApplication } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CacheService } from '../src/cache/cache.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, pressUpdate, send, textUpdate, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const HOUR = 60 * 60 * 1000;

describe('Telegram apply to a club (e2e)', () => {
  const telegram = new FakeTelegram();
  const redis = new Redis(process.env.REDIS_URL as string);
  let app: INestApplication;
  let second: INestApplication;
  let prisma: PrismaService;
  let userId: string;
  let clubId: string;

  beforeAll(async () => {
    turnBotOn(await telegram.start());
    vi.stubEnv('RABBITMQ_URL', ''); // the server sends the messages itself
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
    ({ id: userId } = await app.get(TelegramUsers).create({ telegramId: 42, chatId: 42, name: 'Dana', interestIds: [1] }));

    const host = await prisma.user.create({ data: { name: 'Host' } });
    ({ id: clubId } = await prisma.club.create({
      data: {
        hostId: host.id, title: 'Zebra', description: 'Talk', type: 'speaking', startsAt: new Date(Date.now() + 24 * HOUR),
        durationMin: 60, place: 'Online', language: 'English', seatsTotal: 1,
      },
    }));
    telegram.reset();
  });

  const press = (data: string, server = app) => send(server, pressUpdate(data)).expect(HttpStatus.OK);
  const say = (text: string, server = app) => send(server, textUpdate(text)).expect(HttpStatus.OK);
  const labels = () => telegram.buttons.map(({ text }) => text);
  const data = (label: string) => telegram.buttons.find(({ text }) => text === label)!.callback_data;
  const lastMessage = () => telegram.calls.findLast(({ method }) => method !== 'answerCallbackQuery')?.body.text ?? '';
  const lastAnswer = () => telegram.bodies('answerCallbackQuery').at(-1)?.text;
  const requests = () => prisma.application.findMany({ where: { userId } });
  const openClub = async () => {
    await press('find:menu');
    await press(data(texts.showClubs));
  };

  const takeLastSeat = async () => {
    const other = await prisma.user.create({ data: { name: 'Quick' } });
    await prisma.application.create({ data: { userId: other.id, clubId, message: '', status: 'approved' } });
  };

  const askToJoin = async () => {
    await openClub();
    await press(data(texts.apply));
  };

  const applyTo = async (message = 'Hello!') => {
    await askToJoin();
    await say(message);
    await press(data(texts.send));
  };

  describe('sending a request', () => {
    it('asks for a message, shows it, and sends the request after Send', async () => {
      await askToJoin();
      expect(lastMessage()).toBe(texts.askMessage('Zebra'));

      await say('  Hi, I am <b>new</b>  ');
      expect(lastMessage()).toBe(texts.confirmRequest('Zebra', 'Hi, I am <b>new</b>'));
      expect(labels()).toEqual([texts.send, texts.cancel]);
      expect(await requests()).toEqual([]);

      await press(data(texts.send));

      expect(await requests()).toEqual([expect.objectContaining({ clubId, status: 'pending', message: 'Hi, I am <b>new</b>' })]);
      expect(lastMessage()).toBe(texts.requestSent('Zebra'));
      expect(labels()).toEqual([texts.withdraw]);
    });

    it('can be sent without a message', async () => {
      await askToJoin();
      await press(data(texts.skip));
      expect(lastMessage()).toBe(texts.confirmRequest('Zebra', ''));
      await press(data(texts.send));

      expect(await requests()).toEqual([expect.objectContaining({ message: '' })]);
    });

    it('accepts 500 characters and refuses 501', async () => {
      await askToJoin();
      await say('x'.repeat(501));
      expect(lastMessage()).toBe(texts.messageTooLong);

      await say('x'.repeat(500));
      await press(data(texts.send));

      expect((await requests())[0].message).toHaveLength(500);
    });

    it('takes the newest text when the user types again', async () => {
      await askToJoin();
      await say('First');
      await say('Second');
      await press(data(texts.send));

      expect((await requests())[0].message).toBe('Second');
    });

    it('continues on another server', async () => {
      await askToJoin();
      await say('Hello!', second);
      await press(data(texts.send));

      expect(await requests()).toHaveLength(1);
    });
  });

  describe('repeated and failed updates', () => {
    it('creates one request, and tells the host once, when Send is pressed twice, on two servers', async () => {
      await prisma.club.update({ where: { id: clubId }, data: { host: { update: { telegramId: 41, telegramChatId: 41 } } } });
      const sentTo = (chatId: number) => telegram.calls.filter(({ method, body }) => method !== 'answerCallbackQuery' && body.chat_id === chatId).map(({ body }) => body.text);
      await askToJoin();
      await say('Hello!');
      const button = data(texts.send);

      await Promise.all([press(button), press(button, second)]);

      expect(await requests()).toHaveLength(1);
      expect(sentTo(42).at(-1)).toBe(texts.requestSent('Zebra'));
      await vi.waitFor(() => expect(sentTo(41)).toHaveLength(1));
      await new Promise((resolve) => setTimeout(resolve, 200)); // time for a wrong second message
      expect(sentTo(41)).toEqual([expect.stringContaining('Message: Hello!')]);
    });

    it('shows the request, not an error, when Telegram failed after it was saved', async () => {
      await askToJoin();
      await say('Hello!');
      const update = pressUpdate(data(texts.send));
      telegram.answers = [{ status: 500 }];

      await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(await requests()).toHaveLength(1);
      await send(second, update).expect(HttpStatus.OK);

      expect(await requests()).toHaveLength(1);
      expect(lastMessage()).toBe(texts.requestSent('Zebra'));
      expect(labels()).toEqual([texts.withdraw]);
    });
  });

  describe('a club that cannot be joined', () => {
    it.each([
      ['full', () => takeLastSeat(), texts.clubFull],
      ['started', () => prisma.club.update({ where: { id: clubId }, data: { startsAt: new Date(Date.now() - HOUR) } }), texts.clubStarted],
      ['deleted', () => prisma.club.delete({ where: { id: clubId } }), texts.clubDeleted],
      ['your own', () => prisma.club.update({ where: { id: clubId }, data: { hostId: userId } }), texts.myStatus.host],
    ])('gives the reason when it is %s, at Apply and at Send', async (_case, change, reason) => {
      await openClub();
      const start = data(texts.apply);
      await press(start);
      await say('Hello!');
      const button = data(texts.send);
      await change();

      await press(button);
      expect(lastMessage()).toBe(reason);
      expect(labels()).toEqual([]);

      await press(start);
      expect(lastAnswer()).toBe(reason);
      expect(await requests()).toEqual([]);
    });

    it('has no Apply button when it is full', async () => {
      await takeLastSeat();
      await openClub();

      expect(labels()).toEqual([texts.share, texts.changeFilter]);
    });

    it('shows the status instead of Apply after a decision', async () => {
      for (const status of ['approved', 'declined'] as const) {
        await prisma.application.deleteMany();
        await prisma.application.create({ data: { userId, clubId, message: '', status } });
        await openClub();

        expect(lastMessage()).toContain(texts.myStatus[status]);
        expect(labels()).toEqual([texts.share, texts.changeFilter]);

        await press(`apply:start:${clubId}`);
        expect(lastAnswer()).toBe(texts.myStatus[status]);
      }
    });
  });

  describe('withdrawing', () => {
    it('removes the request, and the user can apply again', async () => {
      await applyTo();
      await press(data(texts.withdraw));

      expect(lastMessage()).toBe(texts.withdrawn);
      expect(await requests()).toEqual([]);

      await applyTo('Again');
      expect(await requests()).toHaveLength(1);
    });

    it('works from the club too', async () => {
      await applyTo();
      await openClub();
      expect(lastMessage()).toContain(texts.myStatus.pending);

      await press(data(texts.withdraw));

      expect(await requests()).toEqual([]);
    });

    it('does not remove a newer request with an old button', async () => {
      await applyTo();
      const old = data(texts.withdraw);
      await press(old);
      await applyTo('Again');

      await press(old);

      expect(lastMessage()).toBe(texts.cannotWithdraw);
      expect(await requests()).toHaveLength(1);
    });

    it('refuses an approved request, and a request of somebody else', async () => {
      await applyTo();
      const button = data(texts.withdraw);
      await prisma.application.updateMany({ data: { status: 'approved' } });
      await press(button);
      expect(lastMessage()).toBe(texts.cannotWithdraw);

      const other = await prisma.user.create({ data: { name: 'Other' } });
      const { id } = await prisma.application.create({ data: { userId: other.id, clubId, message: '' } });
      await press(`request:withdraw:${id}`);

      expect(lastMessage()).toBe(texts.cannotWithdraw);
      expect(await prisma.application.count()).toBe(2);
    });
  });

  describe('an unfinished request', () => {
    it.each([
      ['expires', () => redis.del('telegram:session:42')],
      ['is stopped by /cancel', () => say('/cancel')],
      ['is stopped by the Cancel button', () => press('apply:cancel')],
      ['is stopped by "Find a club"', () => say(texts.find)],
    ])('%s, and the user can start again', async (_case, stop) => {
      await askToJoin();
      await say('Hello!');
      const button = data(texts.send);
      expect(await redis.ttl('telegram:session:42')).toBeGreaterThan(3500);
      await stop();

      await press(button);
      expect(lastAnswer()).toBe(texts.oldButton);
      expect(await requests()).toEqual([]);

      await applyTo();
      expect(await requests()).toHaveLength(1);
    });

    it('refuses the Send button of another club', async () => {
      await askToJoin();
      await say('Hello!');

      await press('apply:send:another-club');

      expect(lastAnswer()).toBe(texts.oldButton);
      expect(await requests()).toEqual([]);
    });

    it('asks for text when the user sends something else', async () => {
      await askToJoin();
      const { message, ...update } = textUpdate('');
      await send(app, { ...update, message: { ...message, text: undefined, sticker: {} } }).expect(HttpStatus.OK);

      expect(lastMessage()).toBe(texts.onlyText);
    });
  });

  it('asks somebody without an account to press Start', async () => {
    await prisma.user.delete({ where: { id: userId } });

    for (const button of [`apply:start:${clubId}`, 'request:withdraw:1']) {
      await press(button);
      expect(lastAnswer()).toBe(texts.startFirst);
    }
  });

  it('keeps every button within the 64 bytes of Telegram', async () => {
    await applyTo();
    await openClub();

    const buttons = telegram.calls.flatMap(({ body }) => body.reply_markup?.inline_keyboard?.flat() ?? []);
    expect(Math.max(...buttons.map((button) => Buffer.byteLength(button.callback_data ?? '')))).toBeLessThanOrEqual(64);
  });
});
