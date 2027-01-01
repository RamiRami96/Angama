import { INestApplication, Logger } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { Test, type TestingModule } from '@nestjs/testing';
import { connect } from 'amqplib';
import { randomUUID } from 'node:crypto';
import { ApplyToClubCommand } from '../src/applications/commands/apply-to-club.command.js';
import { LeaveClubCommand } from '../src/applications/commands/leave-club.command.js';
import { RemoveMemberCommand } from '../src/applications/commands/remove-member.command.js';
import { ReviewRequestCommand } from '../src/applications/commands/review-request.command.js';
import { EditClubCommand } from '../src/clubs/commands/edit-club.command.js';
import { DeleteClubCommand } from '../src/clubs/commands/delete-club.command.js';
import { telegramMessages } from '../src/metrics/metrics.js';
import { MeService } from '../src/me/me.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { QueueService } from '../src/queue/queue.service.js';
import { TELEGRAM_QUEUE, TelegramMessages } from '../src/telegram/telegram.messages.js';
import { formatDate } from '../src/telegram/format-club.js';
import { Reminders } from '../src/telegram/reminders.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { WorkerModule } from '../src/worker.module.js';
import { catchSentryEvents, stopSentry } from './fake-sentry.js';
import { FakeTelegram, TOKEN, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const url = 'amqp://localhost:5672';
const HOUR = 60 * 60 * 1000;
const GUEST = 7_000_000_042; // larger than 32 bits
const HOST = 43;

// The worker of a developer may use the same RabbitMQ, so the tests have their own queues.
const prefix = `test-${randomUUID()}-`;

class TestQueues extends QueueService {
  override publish(queue: string, message: object) { return super.publish(prefix + queue, message); }
  override consume(queue: string, handler: Parameters<QueueService['consume']>[1]) { return super.consume(prefix + queue, handler); }
}

describe('Messages from the bot (e2e, needs RabbitMQ on localhost:5672)', () => {
  const telegram = new FakeTelegram();
  let app: INestApplication;
  let worker: TestingModule | undefined;
  let prisma: PrismaService;
  let commands: CommandBus;
  let logs: ReturnType<typeof vi.spyOn>[];
  let guestId: string;
  let hostId: string;
  let clubId: string;

  const withChannel = async <T>(work: (channel: Awaited<ReturnType<Awaited<ReturnType<typeof connect>>['createChannel']>>) => Promise<T>) => {
    const connection = await connect(url);
    const result = await work(await connection.createChannel());
    await connection.close();

    return result;
  };

  const deleteQueues = () => withChannel(async (channel) => {
    for (const end of ['', '.retry.1', '.retry.2', '.dead']) await channel.deleteQueue(prefix + TELEGRAM_QUEUE + end);
  });

  const deadCount = () => withChannel(async (channel) => (await channel.checkQueue(`${prefix}${TELEGRAM_QUEUE}.dead`)).messageCount);

  const startWorker = async () => {
    const started = await Test.createTestingModule({ imports: [WorkerModule] }).overrideProvider(QueueService).useClass(TestQueues).compile();
    await started.init();

    return started;
  };

  const stopWorker = async (one: TestingModule) => {
    await one.get(PrismaService, { strict: false }).$disconnect();
    await one.close();
  };

  beforeAll(async () => {
    turnBotOn(await telegram.start());
    vi.stubEnv('RABBITMQ_URL', url);
    vi.stubEnv('QUEUE_RETRY_DELAY_MS', '100');
    app = await createTestApp();
    prisma = app.get(PrismaService);
    commands = app.get(CommandBus);
  });

  afterAll(async () => {
    await closeTestApp(app);
    await telegram.stop();
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    logs = (['error', 'warn', 'log'] as const).map((level) => vi.spyOn(Logger.prototype, level).mockImplementation(() => undefined));
    await deleteQueues();
    await resetDb(app);
    await prisma.$executeRaw`TRUNCATE "Outbox", "ProcessedMessage"`;
    const users = app.get(TelegramUsers);
    ({ id: guestId } = await users.create({ telegramId: GUEST, chatId: GUEST, name: 'Guest', interestIds: [1] }));
    ({ id: hostId } = await users.create({ telegramId: HOST, chatId: HOST, name: 'Host', interestIds: [1] }));
    ({ id: clubId } = await prisma.club.create({
      data: {
        hostId, title: '<b>Zebra</b>', description: 'Talk', type: 'speaking', startsAt: new Date(Date.now() + 24 * HOUR),
        durationMin: 60, place: 'Online', language: 'English', seatsTotal: 5,
      },
    }));
    telegram.reset();
    worker = await startWorker();
  });

  afterEach(async () => {
    if (worker) await stopWorker(worker);
    worker = undefined;
    await deleteQueues();
    await prisma.$executeRaw`TRUNCATE "Outbox", "ProcessedMessage"`;
    vi.restoreAllMocks();
  });

  const applyNow = () => commands.execute(new ApplyToClubCommand(clubId, guestId, 'Hi'));
  const texted = () => telegram.sent.map(({ chat_id, text }) => ({ chat_id, text }));
  const processed = (count: number) => vi.waitFor(async () => {
    const sent = await prisma.outbox.findMany({ where: { queue: TELEGRAM_QUEUE } });
    expect(await prisma.processedMessage.count({ where: { id: { in: sent.map(({ id }) => id) } } })).toBe(count);
  }, 8_000);
  const received = { chat_id: HOST, text: [texts.messages.request_received('<b>Zebra</b>'), '', 'Guest', 'Interests: English', 'Message: Hi', '', 'Free seats: 5 of 5'].join('\n') };

  it('tells the organizer about a request, and the applicant about the approval', async () => {
    const { id } = await applyNow();
    await processed(1);
    expect(texted()).toEqual([received]);

    await commands.execute(new ReviewRequestCommand(id, hostId, 'approved'));
    await processed(2);

    expect(texted()[1]).toEqual({ chat_id: GUEST, text: texts.messages.request_approved('<b>Zebra</b>') });
    expect(telegram.sent.every((body) => !('parse_mode' in body))).toBe(true);
  });

  it('does not send a request that was withdrawn before the worker got to it', async () => {
    await stopWorker(worker!);
    const { id } = await applyNow();
    await prisma.application.delete({ where: { id } });
    worker = await startWorker();
    await processed(1);

    expect(telegram.sent).toEqual([]);
  });

  it('still sends a message without details that was queued by an older server', async () => {
    await prisma.outbox.create({ data: { queue: TELEGRAM_QUEUE, payload: { userId: hostId, type: 'request_received', clubTitle: 'Old' } } });
    await processed(1);

    expect(texted()).toEqual([{ chat_id: HOST, text: texts.messages.request_received('Old') }]);
  });

  it('tells the applicant about a decline', async () => {
    const { id } = await applyNow();
    await commands.execute(new ReviewRequestCommand(id, hostId, 'declined'));
    await processed(2);

    expect(texted()).toContainEqual({ chat_id: GUEST, text: texts.messages.request_declined('<b>Zebra</b>') });
  });

  describe('when a club is deleted', () => {
    const join = async (status: 'pending' | 'approved' | 'declined', chatId: number) => {
      const user = await app.get(TelegramUsers).create({ telegramId: chatId, chatId, name: 'Someone', interestIds: [1] });
      await prisma.application.create({ data: { userId: user.id, clubId, message: '', status } });
    };

    it('tells members and waiting applicants, but not the declined', async () => {
      await join('pending', 101);
      await join('approved', 102);
      await join('declined', 103);

      await commands.execute(new DeleteClubCommand(clubId, hostId));
      await processed(2);

      expect(new Set(telegram.sent.map(({ chat_id }) => chat_id))).toEqual(new Set([101, 102]));
      expect(telegram.sent[0].text).toBe(texts.messages.club_deleted('<b>Zebra</b>'));
    });

    it('tells nobody when the club is over, or when somebody else tries to delete it', async () => {
      await join('approved', 102);
      await expect(commands.execute(new DeleteClubCommand(clubId, guestId))).rejects.toThrow('Club not found');
      await prisma.club.update({ where: { id: clubId }, data: { startsAt: new Date(Date.now() - HOUR) } });

      await commands.execute(new DeleteClubCommand(clubId, hostId));

      expect(await prisma.outbox.count()).toBe(0);
    });
  });

  describe('when a member leaves', () => {
    const join = (status: 'pending' | 'approved' = 'approved') => prisma.application.create({ data: { userId: guestId, clubId, message: '', status } });
    const left = { chat_id: HOST, text: texts.memberLeft('Guest', '<b>Zebra</b>') };

    it('tells the host once, with a button to the club', async () => {
      await join();

      const results = await Promise.allSettled([1, 2].map(() => commands.execute(new LeaveClubCommand(clubId, guestId))));
      await processed(1);

      expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(texted()).toEqual([left]);
      expect(telegram.buttons).toEqual([{ text: texts.openClub, callback_data: `mine:open:${clubId}` }]);
    });

    it('tells the host also when the member deletes the account', async () => {
      await join();

      await app.get(MeService).delete(guestId);
      await processed(1);

      expect(texted()).toEqual([left]);
      expect(await prisma.user.count({ where: { id: guestId } })).toBe(0);
    });

    it('does not tell about somebody who was only waiting, or about a club that has started', async () => {
      await join('pending');
      await expect(commands.execute(new LeaveClubCommand(clubId, guestId))).rejects.toThrow('You are not a member');

      await prisma.application.updateMany({ data: { status: 'approved' } });
      await prisma.club.update({ where: { id: clubId }, data: { startsAt: new Date(Date.now() - HOUR) } });
      await commands.execute(new LeaveClubCommand(clubId, guestId));

      expect(await prisma.application.count()).toBe(0);
      expect(await prisma.outbox.count()).toBe(0);
    });
  });

  it('tells a guest what the club looks like when the message is sent, and nothing after they have left', async () => {
    const { id } = await prisma.application.create({ data: { userId: guestId, clubId, message: '', status: 'approved' } });
    const { startsAt } = await prisma.club.findUniqueOrThrow({ where: { id: clubId } });
    await stopWorker(worker!);
    await commands.execute(new EditClubCommand(clubId, hostId, { place: 'Park' }));
    await prisma.club.update({ where: { id: clubId }, data: { place: 'Abay Avenue 10' } });
    worker = await startWorker();
    await processed(1);

    const text = [texts.clubChanged('<b>Zebra</b>'), '', `${formatDate(startsAt)} · 60 min`, 'Place: Abay Avenue 10', 'Language: English'].join('\n');
    expect(texted()).toEqual([{ chat_id: GUEST, text }]);
    expect(telegram.buttons).toEqual([{ text: texts.openClub, callback_data: `mine:open:${clubId}` }]);

    await stopWorker(worker);
    await commands.execute(new EditClubCommand(clubId, hostId, { place: 'Online' }));
    await prisma.application.delete({ where: { id } });
    worker = await startWorker();
    await processed(2);
    expect(telegram.sent).toHaveLength(1);
  });

  it('tells a guest once that the host removed them', async () => {
    const { id } = await prisma.application.create({ data: { userId: guestId, clubId, message: '', status: 'approved' } });

    const results = await Promise.allSettled([1, 2].map(() => commands.execute(new RemoveMemberCommand(id, hostId))));
    await processed(1);

    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(texted()).toEqual([{ chat_id: GUEST, text: texts.messages.member_removed('<b>Zebra</b>') }]);
  });

  describe('reminders', () => {
    const MINUTE = 60 * 1000;
    const inMinutes = (minutes: number) => new Date(Date.now() + minutes * MINUTE);
    const remind = () => new Reminders(prisma).run();
    const told = () => telegram.sent.map(({ chat_id }) => chat_id as number).sort((a, b) => a - b);
    const queued = () => prisma.outbox.count({ where: { queue: TELEGRAM_QUEUE } });

    const join = async (chatId: number, status: 'pending' | 'approved' | 'declined' = 'approved', reviewedAt = inMinutes(-600)) => {
      const user = await app.get(TelegramUsers).create({ telegramId: chatId, chatId, name: 'Someone', interestIds: [1] });
      await prisma.application.create({ data: { userId: user.id, clubId, message: '', status, reviewedAt: status === 'pending' ? null : reviewedAt } });

      return user.id;
    };

    const startIn = (minutes: number) => prisma.club.update({ where: { id: clubId }, data: { startsAt: inMinutes(minutes), createdAt: inMinutes(-1000) } });

    // Queues the reminders while no worker can send them, changes something, and lets a worker go on.
    const changeBeforeSending = async (change: () => Promise<unknown>) => {
      await stopWorker(worker!);
      await remind();
      const count = await queued();
      await change();
      worker = await startWorker();
      await processed(count);
    };

    it('reminds the host and the members once, however many workers look at the same moment', async () => {
      const { startsAt } = await startIn(119);
      await join(101);
      await join(102, 'pending');
      await join(103, 'declined');

      await Promise.all([worker!.get(Reminders).run(), remind(), remind()]);
      await remind();
      await processed(2);

      expect(told()).toEqual([HOST, 101]);
      expect(telegram.sent[0].text).toBe(`${texts.reminder('<b>Zebra</b>')}\n${formatDate(startsAt)}\nPlace: Online`);
      expect(telegram.buttons).toEqual([{ text: texts.openClub, callback_data: `mine:open:${clubId}` }]);
    });

    it.each([['later than in 2 hours', 122], ['in the past', -1]])('leaves out a club that starts %s', async (_case, minutes) => {
      await startIn(minutes);
      await join(101);
      await remind();

      expect(await queued()).toBe(0);
    });

    it('leaves out people who have only just joined, and the host of a club that is only just published', async () => {
      await startIn(60);
      await prisma.club.update({ where: { id: clubId }, data: { createdAt: inMinutes(-10) } });
      await join(101, 'approved', inMinutes(-5));
      await remind();

      expect(await queued()).toBe(0);
    });

    it('leaves out users that the bot cannot write to', async () => {
      await startIn(60);
      await prisma.user.update({ where: { id: hostId }, data: { telegramChatId: null } });
      const blocked = await join(101);
      await prisma.user.update({ where: { id: blocked }, data: { telegramBlockedAt: new Date() } });
      await remind();

      expect(await queued()).toBe(0);
    });

    it('sends nothing to a member who left after the reminder was queued', async () => {
      await startIn(60);
      const userId = await join(101);
      await changeBeforeSending(() => prisma.application.deleteMany({ where: { userId } }));

      expect(told()).toEqual([HOST]);
    });

    it.each([
      ['closed', () => prisma.club.delete({ where: { id: clubId } })],
      ['started', () => startIn(-1)],
      ['moved', () => startIn(600)],
    ])('sends nothing when the club was %s after the reminder was queued', async (_case, change) => {
      await startIn(60);
      await join(101);
      await changeBeforeSending(change);

      expect(await queued()).toBe(2);
      expect(told()).toEqual([]);
    });

    it('reminds again when the club was moved', async () => {
      await startIn(60);
      await remind();
      await processed(1);
      await startIn(90);
      await remind();
      await processed(2);

      expect(told()).toEqual([HOST, HOST]);
    });

    it.each([['TELEGRAM_BOT_ENABLED', 'false'], ['RABBITMQ_URL', '']])('queues nothing with %s=%s', async (name, value) => {
      await startIn(60);
      const before = process.env[name];
      vi.stubEnv(name, value);
      await remind();
      vi.stubEnv(name, before);

      expect(await queued()).toBe(0);
    });
  });

  it('saves nothing to send when the action is refused', async () => {
    await applyNow();
    await expect(applyNow()).rejects.toThrow('You already applied');

    expect(await prisma.outbox.count({ where: { queue: TELEGRAM_QUEUE } })).toBe(1);
  });

  it('saves nothing to send when the transaction fails after the message was added', async () => {
    const messages = app.get(TelegramMessages, { strict: false });
    const queue = messages.queue.bind(messages);
    vi.spyOn(messages, 'queue').mockImplementationOnce(async (...args) => {
      await queue(...args);
      throw new Error('rollback');
    });

    await expect(applyNow()).rejects.toThrow('rollback');

    expect(await prisma.outbox.count()).toBe(0);
    expect(await prisma.application.count()).toBe(0);
  });

  it('sends nothing and queues nothing while the bot is off', async () => {
    vi.stubEnv('TELEGRAM_BOT_ENABLED', 'false');
    await applyNow();
    vi.stubEnv('TELEGRAM_BOT_ENABLED', 'true');

    expect(await prisma.outbox.count({ where: { queue: TELEGRAM_QUEUE } })).toBe(0);
  });

  it('skips a user who has no Telegram', async () => {
    await prisma.user.update({ where: { id: hostId }, data: { telegramId: null, telegramChatId: null } });
    await applyNow();
    await processed(1);

    expect(telegram.sent).toEqual([]);
  });

  it('does not undo the request while Telegram is down, tries again, and hides the token', async () => {
    telegram.answers = [{ status: 502 }, { status: 502 }];
    await applyNow();
    await processed(1);

    expect(await prisma.application.count()).toBe(1);
    expect(texted()).toEqual([received]);
    expect(JSON.stringify(logs.flatMap((log) => log.mock.calls))).not.toContain(TOKEN);
  });

  it.each([
    ['sent', 1, []],
    ['failed', 1, [{ status: 502 }]],
    ['refused', 1, [{ status: 400 }]],
    ['blocked', 1, [{ status: 403 }]],
    ['failed', 0, [{ status: 429, body: { parameters: { retry_after: 1 } } }]], // waiting for a turn is not a failure
  ])('counts "%s" messages: %i', async (result, expected, answers) => {
    const count = async () => (await telegramMessages.get()).values.find(({ labels }) => labels.result === result)?.value ?? 0;
    const before = await count();
    telegram.answers = answers;
    await applyNow();
    await processed(1);

    expect(await count()).toBe(before + expected);
  });

  it.each([
    ['refuses a message, which is then lost', [{ status: 400 }]],
    ['cannot be reached three times', [{ status: 500 }, { status: 500 }, { status: 500 }]],
  ])('tells Sentry when Telegram %s, without the token, names or texts', async (_case, answers) => {
    const events = catchSentryEvents();
    telegram.answers = answers;
    await applyNow();

    await vi.waitFor(() => expect(events).toHaveLength(1), { timeout: 10_000 });
    const sent = JSON.stringify(events);
    expect(sent).toContain('sendMessage');
    for (const secret of [TOKEN, 'Guest', 'Zebra', 'chat_id']) expect(sent).not.toContain(secret);
    await stopSentry();
  });

  it('keeps a message in telegram.dead after the last try', async () => {
    vi.stubEnv('TELEGRAM_API_URL', 'http://127.0.0.1:1');
    await stopWorker(worker!);
    worker = await startWorker();
    await applyNow();

    await vi.waitFor(async () => { expect(await deadCount()).toBe(1); }, 10_000);
    vi.stubEnv('TELEGRAM_API_URL', telegram.url);

    expect(await prisma.application.count()).toBe(1);
    expect(JSON.stringify(logs.flatMap((log) => log.mock.calls))).not.toContain(TOKEN);
  });

  it('stops writing to a user who blocked the bot, until they press Start', async () => {
    telegram.answers = [{ status: 403 }];
    await applyNow();
    await processed(1);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: hostId } })).telegramBlockedAt).not.toBeNull();

    await prisma.application.deleteMany();
    await applyNow();
    await processed(2);
    expect(telegram.sent).toEqual([]);

    await app.get(TelegramUsers).comeBack(HOST, HOST);
    await prisma.application.deleteMany();
    await applyNow();
    await processed(3);
    expect(texted()).toEqual([received]);
  });

  it('does not repeat a message that Telegram will never accept', async () => {
    telegram.answers = [{ status: 400 }];
    await applyNow();
    await processed(1);

    expect(telegram.sent).toEqual([]);
    expect(await deadCount()).toBe(0);
  });

  it('waits as long as Telegram asks, with all messages', async () => {
    telegram.answers = [{ status: 429, body: { parameters: { retry_after: 2 } } }];
    const startedAt = Date.now();
    await applyNow();
    await vi.waitFor(() => expect(telegram.answers).toEqual([]), 5_000);
    await prisma.application.deleteMany();
    await applyNow();
    await processed(2);

    expect(Date.now() - startedAt).toBeGreaterThan(2000);
    expect(telegram.sentAt.every((at) => at - startedAt > 2000)).toBe(true);
    expect(texted()).toEqual([received, received]);
  });

  it('loses nothing when the worker stops while it is sending', async () => {
    telegram.answers = [{ status: 429, body: { parameters: { retry_after: 60 } } }];
    await applyNow();
    await vi.waitFor(() => expect(telegram.answers).toEqual([]), 5_000);
    expect(telegram.sent).toEqual([]);

    await stopWorker(worker!);
    worker = await startWorker();
    await processed(1);

    expect(texted()).toEqual([received]);
  });

  it('sends right away without RabbitMQ', async () => {
    vi.stubEnv('RABBITMQ_URL', '');
    await applyNow();
    await vi.waitFor(() => expect(texted()).toEqual([received]));
    vi.stubEnv('RABBITMQ_URL', url);

    expect(await prisma.outbox.count({ where: { queue: TELEGRAM_QUEUE } })).toBe(0);
  });
});
