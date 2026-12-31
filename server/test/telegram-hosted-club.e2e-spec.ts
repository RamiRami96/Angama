import { HttpStatus, INestApplication } from '@nestjs/common';
import { CacheService } from '../src/cache/cache.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, pressUpdate, send, textUpdate, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const HOUR = 60 * 60 * 1000;

describe('Telegram manage a hosted club (e2e)', () => {
  const telegram = new FakeTelegram();
  let app: INestApplication;
  let second: INestApplication;
  let prisma: PrismaService;
  let userId: string;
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

  const addClub = async (hostId: string, title: string, hours = 24) => (await prisma.club.create({
    data: {
      hostId, title, description: 'Practice together', type: 'speaking', startsAt: new Date(Date.now() + hours * HOUR),
      durationMin: 60, place: 'Online', language: 'English', seatsTotal: 5,
    },
  })).id;

  // Requests in the order they arrived.
  const addRequests = async (count: number, status: 'pending' | 'approved' | 'declined' = 'pending') => {
    const ids: string[] = [];
    for (let i = 1; i <= count; i++) {
      const user = await prisma.user.create({ data: { name: `Guest ${i}` } });
      ids.push((await prisma.application.create({
        data: { userId: user.id, clubId, message: `Hello ${i}`, status, appliedAt: new Date(Date.now() - HOUR + i * 1000) },
      })).id);
    }

    return ids;
  };

  beforeEach(async () => {
    await resetDb(app);
    ({ id: userId } = await addUser(42, 'Dana'));
    clubId = await addClub(userId, 'Zebra');
    telegram.reset();
  });

  const press = (data: string, chatId = 42, server = app) => send(server, pressUpdate(data, chatId)).expect(HttpStatus.OK);
  const say = (text: string) => send(app, textUpdate(text)).expect(HttpStatus.OK);
  const labels = () => telegram.buttons.map(({ text }) => text);
  const data = (label: string) => telegram.buttons.find(({ text }) => text === label)!.callback_data;
  const shown = () => telegram.calls.findLast(({ method }) => method !== 'answerCallbackQuery')?.body.text ?? '';
  const lastAnswer = () => telegram.bodies('answerCallbackQuery').at(-1)?.text;

  it('offers to manage the club from My clubs and from Host a club', async () => {
    await addRequests(2);
    await addRequests(1, 'approved');
    const buttons = [texts.waiting(2), texts.share, texts.closeClub, texts.toMyClubs];

    await say(texts.myClubs);
    await press(data('Zebra'));
    expect(labels()).toEqual(buttons);

    await say(texts.host);
    expect(shown()).toContain(texts.alreadyHosting);
    expect(labels()).toEqual(buttons);
  });

  describe('waiting requests', () => {
    it('has pages of five, oldest first, without the answered ones', async () => {
      await addRequests(2, 'declined');
      await addRequests(7);
      await press(`mine:open:${clubId}`);

      await press(data(texts.waiting(7)));
      expect(labels()).toEqual(['Guest 1', 'Guest 2', 'Guest 3', 'Guest 4', 'Guest 5', texts.next, texts.toClub]);
      expect(shown()).toContain('Guest 1: Hello 1');
      const next = data(texts.next);
      expect(Buffer.byteLength(next)).toBeLessThanOrEqual(64);

      await press(next, 42, second);
      expect(labels()).toEqual(['Guest 6', 'Guest 7', texts.firstPage, texts.toClub]);

      await press(data(texts.firstPage));
      expect(labels()).toContain('Guest 1');
    });

    it('goes on after a request that was answered, and says so when it was withdrawn', async () => {
      const ids = await addRequests(7);
      await press(`waiting:first:${clubId}`);
      const next = data(texts.next);

      await prisma.application.update({ where: { id: ids[4] }, data: { status: 'approved' } });
      await press(next);
      expect(labels()).toEqual(['Guest 6', 'Guest 7', texts.firstPage, texts.toClub]);

      await prisma.application.delete({ where: { id: ids[4] } });
      await press(next);
      expect(shown()).toBe(texts.requestGone);
      expect(labels()).toEqual([texts.toMyClubs]);
    });

    it('starts over when nobody is left on the next page', async () => {
      const ids = await addRequests(6);
      await press(`waiting:first:${clubId}`);
      await prisma.application.delete({ where: { id: ids[5] } });

      await press(data(texts.next));
      expect(labels()).toEqual(['Guest 1', 'Guest 2', 'Guest 3', 'Guest 4', 'Guest 5', texts.toClub]);
    });

    it('opens a request, approves it, and goes back to the others', async () => {
      const [first] = await addRequests(2);
      await press(`waiting:first:${clubId}`);
      await press(data('Guest 1'));
      expect(shown()).toContain('Message: Hello 1');
      expect(labels()).toEqual([texts.approve, texts.decline, texts.toRequests]);

      await press(data(texts.approve));
      expect(shown()).toContain(texts.decision.approved);
      expect(await prisma.application.findUnique({ where: { id: first } })).toMatchObject({ status: 'approved' });

      await press(data(texts.toRequests));
      expect(labels()).toEqual(['Guest 2', texts.toClub]);
    });

    it('says when nobody waits', async () => {
      await press(`waiting:first:${clubId}`);
      expect(shown()).toBe(texts.nobodyWaits);
      expect(labels()).toEqual([texts.toClub]);
    });

    it('stays below the limit of Telegram, whatever people wrote', async () => {
      const ids = await addRequests(5);
      await prisma.application.updateMany({ where: { id: { in: ids } }, data: { message: '😀\n'.repeat(400) } });
      await prisma.user.updateMany({ where: { name: { startsWith: 'Guest' } }, data: { name: '😀'.repeat(2000) } });
      await press(`waiting:first:${clubId}`);

      expect(shown()).toContain('😀…');
      expect(shown().length).toBeLessThan(4096);
    });

    it('shows nothing to another user', async () => {
      const [id] = await addRequests(6);
      await addUser(43, 'Mira');

      for (const button of [`waiting:first:${clubId}`, `waiting:after:${id}`, `waiting:open:${id}`]) {
        await press(button, 43);
        expect(shown()).not.toContain('Guest');
        expect(labels()).toEqual([texts.toMyClubs]);
      }
    });
  });

  describe('closing', () => {
    it('asks first, tells the members, and lets the user host again', async () => {
      const member = await addUser(43, 'Mira');
      await prisma.application.create({ data: { userId: member.id, clubId, message: '', status: 'approved' } });
      await press(`mine:open:${clubId}`);
      await press(data(texts.closeClub));
      expect(shown()).toBe(texts.confirmClose('Zebra', true));
      expect(labels()).toEqual([texts.closeYes, texts.cancel]);
      expect(await prisma.club.count()).toBe(1);

      await press(data(texts.closeYes));
      expect(telegram.bodies('editMessageText').at(-1)?.text).toBe(texts.notHosting);
      expect(await prisma.club.count()).toBe(0);
      await vi.waitFor(() => expect(telegram.sent.filter((body) => body.chat_id === 43).map(({ text }) => text)).toEqual([texts.messages.club_deleted('Zebra')]));

      await say(texts.host);
      expect(shown()).toContain('Step 1 of 8');
    });

    it('closes a finished club without telling anybody', async () => {
      await prisma.club.update({ where: { id: clubId }, data: { startsAt: new Date(Date.now() - HOUR) } });
      const member = await addUser(43, 'Mira');
      await prisma.application.create({ data: { userId: member.id, clubId, message: '', status: 'approved' } });
      await say(texts.host);
      await press(data(texts.closeClub));
      expect(shown()).toBe(texts.confirmClose('Zebra', false));
      await press(data(texts.closeYes));

      expect(await prisma.club.count()).toBe(0);
      expect(await prisma.outbox.count({ where: { payload: { path: ['type'], equals: 'club_deleted' } } })).toBe(0);
    });

    it('goes back when it is cancelled', async () => {
      await press(`hosted:close:${clubId}`);
      await press(data(texts.cancel));

      expect(labels()).toContain(texts.closeClub);
      expect(await prisma.club.count()).toBe(1);
    });

    it('gives the same result twice, and an old button does not close a newer club', async () => {
      const update = pressUpdate(`hosted:closed:${clubId}`);
      telegram.answers = [{ status: 500 }];
      await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
      await addClub(userId, 'Newer');
      await send(second, update).expect(HttpStatus.OK);
      await press(`hosted:closed:${clubId}`);
      await press(`hosted:close:${clubId}`);

      expect(shown()).toBe(texts.notHosting);
      expect((await prisma.club.findMany()).map(({ title }) => title)).toEqual(['Newer']);
    });

    it('lets only the host close it', async () => {
      await addUser(43, 'Mira');
      for (const action of ['close', 'closed']) {
        await press(`hosted:${action}:${clubId}`, 43);
        expect(shown()).toBe(texts.notHosting);
      }
      await press(`hosted:closed:${clubId}`, 999);
      expect(lastAnswer()).toBe(texts.startFirst);

      expect(await prisma.club.count()).toBe(1);
    });
  });
});
