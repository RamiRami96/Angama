import { HttpStatus, INestApplication } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ReviewRequestCommand } from '../src/applications/commands/review-request.command.js';
import { CacheService } from '../src/cache/cache.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { applyTo } from './actions.js';
import { FakeTelegram, pressUpdate, send, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const HOST = 42;

// Without RabbitMQ the server sends the messages itself, so the whole way is tested here.
describe('Telegram approve and decline (e2e)', () => {
  const telegram = new FakeTelegram();
  let app: INestApplication;
  let second: INestApplication;
  let prisma: PrismaService;
  let hostId: string;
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
    vi.unstubAllEnvs();
  });

  const addUser = (chatId: number, name: string) => app.get(TelegramUsers).create({ telegramId: chatId, chatId, name, interestIds: [1] });

  beforeEach(async () => {
    await resetDb(app);
    ({ id: hostId } = await addUser(HOST, 'Host'));
    ({ id: clubId } = await prisma.club.create({
      data: {
        hostId, title: 'Zebra', description: 'Talk', type: 'speaking', startsAt: new Date(Date.now() + 86_400_000),
        durationMin: 60, place: 'Online', language: 'English', seatsTotal: 1,
      },
    }));
    telegram.reset();
  });

  const press = (data: string, chatId = HOST, server = app) => send(server, pressUpdate(data, chatId)).expect(HttpStatus.OK);
  const labels = () => telegram.buttons.map(({ text }) => text);
  const shown = () => telegram.bodies('editMessageText').at(-1)?.text;
  // Not labels(): a message to the guest can arrive after the change, and it has no buttons.
  const shownLabels = () => telegram.bodies('editMessageText').at(-1)?.reply_markup?.inline_keyboard?.flat().map(({ text }) => text);
  const lastAnswer = () => telegram.bodies('answerCallbackQuery').at(-1)?.text;
  const toldTo = (chatId: number) => telegram.sent.filter((body) => body.chat_id === chatId).map(({ text }) => text);
  const statusOf = async (id: string) => (await prisma.application.findUnique({ where: { id } }))?.status;

  // Applies as a user of the bot, and waits until the organizer has the message.
  const applyAs = async (chatId: number, name: string) => {
    const user = await addUser(chatId, name);
    const before = toldTo(HOST).length;
    const { id } = await applyTo(app, user.id, clubId, 'Hello <b>there</b>');
    await vi.waitFor(() => expect(toldTo(HOST)).toHaveLength(before + 1));

    return id;
  };

  it('shows the applicant, with buttons, and approves', async () => {
    const id = await applyAs(101, 'Dana');
    expect(toldTo(HOST)[0]).toContain('Dana\nInterests: English\nMessage: Hello <b>there</b>\n\nFree seats: 1 of 1');
    expect(labels()).toEqual([texts.approve, texts.decline]);

    await press(telegram.buttons[0].callback_data);

    expect(await statusOf(id)).toBe('approved');
    expect(shown()).toMatch(new RegExp(`Dana[^]*${texts.decision.approved}$`));
    expect(shownLabels()).toEqual([texts.toRequests]);
    await vi.waitFor(() => expect(toldTo(101)).toEqual([texts.messages.request_approved('Zebra')]));
  });

  it('declines', async () => {
    const id = await applyAs(101, 'Dana');

    await press(telegram.buttons[1].callback_data);

    expect(await statusOf(id)).toBe('declined');
    expect(shown()).toContain(texts.decision.declined);
    await vi.waitFor(() => expect(toldTo(101)).toEqual([texts.messages.request_declined('Zebra')]));
  });

  it('lets only the organizer decide', async () => {
    const id = await applyAs(101, 'Dana');
    await addUser(102, 'Stranger');

    for (const chatId of [101, 102]) {
      await press(`request:approve:${id}`, chatId);
      expect(lastAnswer()).toBe(texts.oldButton);
    }
    await press(`request:approve:${id}`, 999);
    expect(lastAnswer()).toBe(texts.startFirst);

    expect(await statusOf(id)).toBe('pending');
    expect(telegram.bodies('editMessageText')).toEqual([]);
  });

  it('accepts one of two approvals for the last seat, on two servers', async () => {
    const first = await applyAs(101, 'Dana');
    const other = await applyAs(102, 'Mira');

    // The host's own chat runs one update at a time, so the second approval goes around the bot.
    const results = await Promise.allSettled([
      press(`request:approve:${first}`),
      second.get(CommandBus).execute(new ReviewRequestCommand(other, hostId, 'approved')),
    ]);

    expect(results[0].status).toBe('fulfilled');
    expect(await prisma.application.count({ where: { status: 'approved' } })).toBe(1);
  });

  it('says that the club is full, and still lets the organizer decline', async () => {
    const first = await applyAs(101, 'Dana');
    const other = await applyAs(102, 'Mira');
    await press(`request:approve:${first}`);

    await press(`request:approve:${other}`);
    expect(lastAnswer()).toBe(texts.clubFull);
    expect(shown()).toContain('No free seats');
    expect(shownLabels()).toEqual([texts.approve, texts.decline, texts.toRequests]);

    await press(`request:decline:${other}`);
    expect(await statusOf(other)).toBe('declined');
  });

  it('approves somebody who is late, but not after the club is over, and still lets the organizer decline', async () => {
    // Their own chats: the test before this one does not wait for its last message.
    const late = await applyAs(103, 'Dana');
    const tooLate = await applyAs(104, 'Mira');
    const startedAgo = (minutes: number) => prisma.club.update({ where: { id: clubId }, data: { seatsTotal: 2, startsAt: new Date(Date.now() - minutes * 60_000) } });

    await startedAgo(59);
    await press(`request:approve:${late}`);
    expect(await statusOf(late)).toBe('approved');

    await startedAgo(61);
    await press(`request:approve:${tooLate}`);
    expect(lastAnswer()).toBe('This club is already over.');
    expect(await statusOf(tooLate)).toBe('pending');
    expect(toldTo(104)).toEqual([]);

    await press(`request:decline:${tooLate}`);
    expect(await statusOf(tooLate)).toBe('declined');
  });

  it('shows the first decision after a second press, also when it was the other button', async () => {
    const id = await applyAs(101, 'Dana');

    await Promise.all([press(`request:approve:${id}`), press(`request:approve:${id}`, HOST, second)]);
    await press(`request:decline:${id}`);

    expect(await statusOf(id)).toBe('approved');
    expect(shown()).toContain(texts.decision.approved);
    await vi.waitFor(() => expect(toldTo(101)).toHaveLength(1));
  });

  it('shows a decision that was made in another place', async () => {
    const id = await applyAs(101, 'Dana');
    await app.get(CommandBus).execute(new ReviewRequestCommand(id, hostId, 'declined'));

    await press(`request:approve:${id}`);

    expect(await statusOf(id)).toBe('declined');
    expect(shown()).toContain(texts.decision.declined);
  });

  it('refuses to approve a withdrawn request', async () => {
    const id = await applyAs(101, 'Dana');
    await press(`request:withdraw:${id}`, 101);

    await press(`request:approve:${id}`);

    expect(shown()).toBe(texts.requestGone);
    expect(labels()).toEqual([]);
    expect(await prisma.application.count()).toBe(0);
  });

  it('shows the decision when Telegram failed after it was saved', async () => {
    const id = await applyAs(101, 'Dana');
    await prisma.user.updateMany({ where: { telegramId: 101 }, data: { telegramBlockedAt: new Date() } }); // only the edit goes to Telegram
    const update = pressUpdate(`request:approve:${id}`, HOST);
    telegram.answers = [{ status: 500 }];

    await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(await statusOf(id)).toBe('approved');
    await send(second, update).expect(HttpStatus.OK);

    expect(shown()).toContain(texts.decision.approved);
  });

  it('keeps the buttons within the 64 bytes of Telegram', async () => {
    await applyAs(101, 'Dana');

    expect(Math.max(...telegram.buttons.map((button) => Buffer.byteLength(button.callback_data)))).toBeLessThanOrEqual(64);
  });
});
