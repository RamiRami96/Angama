import { HttpStatus, INestApplication, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CacheService } from '../src/cache/cache.service.js';
import { telegramLimited, telegramUpdates } from '../src/metrics/metrics.js';
import { UPDATES_PER_MINUTE } from '../src/telegram/telegram.bot.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, nextUpdateId, pressUpdate, send, startUpdate, textUpdate, TOKEN, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb, resetRateLimits } from './helpers.js';

describe('Telegram bot switched off (e2e)', () => {
  it('starts without a token, and the webhook does not exist', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    const app = await createTestApp();

    await send(app, startUpdate()).expect(HttpStatus.NOT_FOUND);

    await closeTestApp(app);
    vi.unstubAllEnvs();
  });
});

describe('Telegram webhook (e2e)', () => {
  const telegram = new FakeTelegram();
  let app: INestApplication;
  let second: INestApplication;

  beforeAll(async () => {
    turnBotOn(await telegram.start());
    app = await createTestApp();
    second = await createTestApp();

    // A server that has just started is not connected to Redis yet, and fails the first updates.
    for (const server of [app, second]) await vi.waitFor(() => server.get(CacheService).isMarked('ready?'));
  });

  afterAll(async () => {
    await closeTestApp(app);
    await closeTestApp(second);
    await telegram.stop();
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    await resetDb(app);
    telegram.reset();
  });

  it('answers /start', async () => {
    await send(app, startUpdate(42)).expect(HttpStatus.OK);

    expect(telegram.sent).toEqual([expect.objectContaining({ chat_id: 42, text: expect.stringContaining('äñgämä') })]);
  });

  it('works with a chat id that is larger than 32 bits', async () => {
    await send(app, startUpdate(7_000_000_000)).expect(HttpStatus.OK);

    expect(telegram.sent[0].chat_id).toBe(7_000_000_000);
  });

  it('rejects a wrong or missing secret', async () => {
    await send(app, startUpdate(), 'wrong').expect(HttpStatus.UNAUTHORIZED);
    await send(app, startUpdate(), null).expect(HttpStatus.UNAUTHORIZED);

    expect(telegram.sent).toEqual([]);
  });

  it('answers once when the same update comes again', async () => {
    const update = startUpdate();

    await send(app, update).expect(HttpStatus.OK);
    await send(second, update).expect(HttpStatus.OK);

    expect(telegram.sent).toHaveLength(1);
  });

  it('answers once when two servers get the same update at the same moment', async () => {
    const update = startUpdate();
    telegram.answers = [{ delayMs: 200 }];

    const results = await Promise.all([send(app, update), send(second, update)]);

    expect(results.map((res) => res.status)).toEqual([HttpStatus.OK, HttpStatus.OK]);
    expect(telegram.sent).toHaveLength(1);
  });

  it('can process an update again after it failed', async () => {
    const update = startUpdate();
    telegram.answers = [{ status: 500 }];

    await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(telegram.sent).toHaveLength(0);

    await send(second, update).expect(HttpStatus.OK);
    expect(telegram.sent).toHaveLength(1);
  });

  it('handles one chat one update at a time, on any server', async () => {
    telegram.answers = [{ delayMs: 200 }, { delayMs: 200 }];

    await Promise.all([send(app, startUpdate(42)).expect(HttpStatus.OK), send(second, startUpdate(42)).expect(HttpStatus.OK)]);

    expect(telegram.sent).toHaveLength(2);
    expect(telegram.mostBusy).toBe(1);
  });

  it('does not make other chats wait', async () => {
    telegram.answers = [{ delayMs: 300 }, { delayMs: 300 }];

    await Promise.all([send(app, startUpdate(42)).expect(HttpStatus.OK), send(second, startUpdate(43)).expect(HttpStatus.OK)]);

    expect(telegram.mostBusy).toBe(2);
  });

  it('asks Telegram to come back when the chat stays busy, and does not count the update as done', async () => {
    const redis = new Redis(process.env.REDIS_URL as string);
    await redis.set('telegram:lock:77', 'another server', 'PX', 60_000);
    const update = startUpdate(77);

    await send(app, update).expect(HttpStatus.SERVICE_UNAVAILABLE);
    expect(await redis.get('telegram:lock:77')).toBe('another server');

    await redis.del('telegram:lock:77');
    redis.disconnect();
    await send(app, update).expect(HttpStatus.OK);
    expect(telegram.sent).toHaveLength(1);
  });

  it('counts the update as done when the user has blocked the bot', async () => {
    const update = startUpdate();
    telegram.answers = [{ status: 403 }];

    await send(app, update).expect(HttpStatus.OK);
    await send(app, update).expect(HttpStatus.OK);

    expect(telegram.sent).toHaveLength(0);
  });

  it('counts the update as done when Telegram refuses the answer, because another try gets the same', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const update = startUpdate();
    telegram.answers = [{ status: 400 }];

    await send(app, update).expect(HttpStatus.OK);
    await send(app, update).expect(HttpStatus.OK);

    expect(telegram.sent).toHaveLength(0);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('Refused by the test'));
    error.mockRestore();
  });

  it('stays silent in groups and for updates it does not know', async () => {
    await send(app, startUpdate(-100, 'group')).expect(HttpStatus.OK);
    await send(app, { update_id: nextUpdateId(), poll: {} }).expect(HttpStatus.OK);

    expect(telegram.sent).toEqual([]);
  });

  it('counts every update once, by its result', async () => {
    const count = async (result: string) =>
      (await telegramUpdates.get()).values.find(({ metricName, labels }) => metricName?.endsWith('_count') && labels.result === result)?.value ?? 0;
    const before = await Promise.all(['done', 'repeated', 'failed'].map(count));

    const update = startUpdate();
    telegram.answers = [{ status: 500 }];
    await send(app, update);
    await send(app, update);
    await send(second, update);

    expect(await Promise.all(['done', 'repeated', 'failed'].map(count))).toEqual(before.map((value) => value + 1));
  });

  describe('limit for one user', () => {
    const limited = async () => (await telegramLimited.get()).values[0].value;

    beforeEach(async () => {
      await resetRateLimits();
      vi.stubEnv('THROTTLE_DISABLED', 'false');
      for (let i = 0; i < UPDATES_PER_MINUTE; i++) await send(i % 2 ? app : second, textUpdate('hello', 42)).expect(HttpStatus.OK);
      telegram.reset();
    });

    afterEach(async () => {
      vi.stubEnv('THROTTLE_DISABLED', 'true');
      await resetRateLimits();
    });

    it('says it once, then stays silent, on any server, and still answers buttons', async () => {
      const before = await limited();
      const update = textUpdate('hello', 42);
      await send(app, update).expect(HttpStatus.OK);
      await send(second, update).expect(HttpStatus.OK); // the same update again
      await send(second, textUpdate('/start', 42)).expect(HttpStatus.OK);
      expect(telegram.sent).toEqual([expect.objectContaining({ chat_id: 42, text: texts.tooMany })]);

      await send(app, pressUpdate('find:menu', 42)).expect(HttpStatus.OK);
      expect(telegram.bodies('answerCallbackQuery')).toEqual([expect.objectContaining({ text: texts.tooMany })]);
      expect(telegram.calls).toHaveLength(2);
      expect(await limited()).toBe(before + 3);
    });

    it('does not touch other users, and ends by itself', async () => {
      await send(app, startUpdate(43)).expect(HttpStatus.OK);
      expect(telegram.sent).toEqual([expect.objectContaining({ chat_id: 43, text: texts.askInterests })]);

      await resetRateLimits(); // what the expiry time does after a minute
      await send(app, startUpdate(42)).expect(HttpStatus.OK);
      expect(telegram.sent[1]).toMatchObject({ chat_id: 42, text: texts.askInterests });
    });
  });

  it('fails without an answer when Redis is down, so Telegram sends the update again', async () => {
    vi.stubEnv('REDIS_URL', 'redis://127.0.0.1:1');
    const broken = await createTestApp();
    vi.stubEnv('REDIS_URL', 'redis://localhost:6379/15');

    await send(broken, startUpdate()).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(telegram.sent).toEqual([]);

    await closeTestApp(broken);
  });

  it('does not write the token to the log when Telegram cannot be reached', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.stubEnv('TELEGRAM_API_URL', 'http://127.0.0.1:1');
    const offline = await createTestApp();
    await vi.waitFor(() => offline.get(CacheService).isMarked('ready?'));

    await send(offline, startUpdate()).expect(HttpStatus.INTERNAL_SERVER_ERROR);

    expect(error).toHaveBeenCalled();
    expect(JSON.stringify(error.mock.calls)).not.toContain(TOKEN);

    error.mockRestore();
    await closeTestApp(offline);
  });
});
