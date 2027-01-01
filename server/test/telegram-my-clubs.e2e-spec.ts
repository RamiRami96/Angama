import { HttpStatus, INestApplication } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { Redis } from 'ioredis';
import { CacheService } from '../src/cache/cache.service.js';
import { FindClubsQuery } from '../src/clubs/queries/find-clubs.query.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { TelegramUsers } from '../src/telegram/telegram.users.js';
import { texts } from '../src/telegram/texts.js';
import { FakeTelegram, pressUpdate, send, textUpdate, turnBotOn } from './fake-telegram.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

const HOUR = 60 * 60 * 1000;

describe('Telegram my clubs and profile (e2e)', () => {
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

  const addUser = (chatId: number, name: string) => app.get(TelegramUsers).create({ telegramId: chatId, chatId, name, interestIds: [1, 3] });

  beforeEach(async () => {
    await resetDb(app);
    await redis.del('telegram:session:42');
    ({ id: userId } = await addUser(42, 'Dana'));
    telegram.reset();
  });

  type Status = 'pending' | 'approved' | 'declined' | 'host';

  // A club of somebody else that the user has a request for, or their own.
  const addClub = async (title: string, status: Status, hours = 24, seatsTotal = 5) => {
    const hostId = status === 'host' ? userId : (await prisma.user.create({ data: { name: 'Host' } })).id;
    const { id } = await prisma.club.create({
      data: {
        hostId, title, description: 'Talk', type: 'speaking', startsAt: new Date(Date.now() + hours * HOUR),
        durationMin: 60, place: 'Online', language: 'English', seatsTotal,
      },
    });
    if (status !== 'host') await prisma.application.create({ data: { userId, clubId: id, message: '', status } });

    return id;
  };

  const press = (data: string, server = app) => send(server, pressUpdate(data)).expect(HttpStatus.OK);
  const say = (text: string) => send(app, textUpdate(text)).expect(HttpStatus.OK);
  const labels = () => telegram.buttons.map(({ text }) => text);
  const data = (label: string) => telegram.buttons.find(({ text }) => text === label)!.callback_data;
  const shown = () => telegram.calls.findLast(({ method }) => method !== 'answerCallbackQuery')?.body.text ?? '';
  const lastAnswer = () => telegram.bodies('answerCallbackQuery').at(-1)?.text;

  describe('my clubs', () => {
    it('lists the hosted club first, then by date, without declined and finished ones', async () => {
      await addClub('Later', 'approved', 48);
      await addClub('Sooner', 'pending', 24);
      await addClub('Declined', 'declined');
      await addClub('Finished', 'approved', -2);
      await addClub('Mine', 'host', -5);

      await say(texts.myClubs);

      expect(labels()).toEqual(['Mine', 'Sooner', 'Later']);
      expect(shown()).toMatch(new RegExp(`Mine\n.*\n${texts.myStatus.host}\n\nSooner\n.*\n${texts.myStatus.pending}\n\nLater\n.*\n${texts.myStatus.approved}$`));
    });

    it('keeps a club until it is over, so somebody who is late can find the place', async () => {
      await addClub('Running', 'approved', -0.5);

      await say(texts.myClubs);

      expect(labels()).toEqual(['Running']);
    });

    it('says when there are none', async () => {
      await say(texts.myClubs);

      expect(shown()).toBe(texts.noMyClubs);
      expect(labels()).toEqual([]);
    });

    it('has pages, and shows the last one when the list got shorter', async () => {
      for (let i = 1; i <= 11; i++) await addClub(`Club ${i}`, 'approved', i);
      await say(texts.myClubs);
      expect(labels()).toEqual(['Club 1', 'Club 2', 'Club 3', 'Club 4', 'Club 5', texts.next]);

      await press(data(texts.next));
      expect(labels()).toEqual(['Club 6', 'Club 7', 'Club 8', 'Club 9', 'Club 10', texts.back, texts.next]);
      const last = data(texts.next);
      await press(last);
      expect(labels()).toEqual(['Club 11', texts.back]);

      await prisma.club.deleteMany({ where: { title: { in: ['Club 10', 'Club 11'] } } });
      await press(last);
      expect(labels()).toEqual(['Club 6', 'Club 7', 'Club 8', 'Club 9', texts.back]);
      await press('mine:page:nonsense');
      expect(labels()).toContain('Club 1');
    });

    it('leaves a club after a confirmation, and frees the seat', async () => {
      const id = await addClub('Zebra', 'approved', 24, 1);
      await say(texts.myClubs);
      await press(data('Zebra'));
      expect(shown()).toContain('No free seats');
      expect(labels()).toEqual([texts.leave, texts.share, texts.toMyClubs]);

      await press(data(texts.leave));
      expect(shown()).toBe(texts.confirmLeave('Zebra'));
      expect(await prisma.application.count()).toBe(1);
      const yes = data(texts.leaveYes);
      await Promise.all([press(yes), press(yes, second)]);

      expect(shown()).toBe(texts.notMember);
      expect(await prisma.application.count()).toBe(0);
      await press(`mine:open:${id}`);
      expect(shown()).toContain('Free seats: 1 of 1');
    });

    it('can cancel leaving', async () => {
      await addClub('Zebra', 'approved');
      await say(texts.myClubs);
      await press(data('Zebra'));
      await press(data(texts.leave));
      await press(data(texts.cancel));

      expect(labels()).toContain(texts.leave);
      expect(await prisma.application.count()).toBe(1);
    });

    it('withdraws a waiting request', async () => {
      await addClub('Zebra', 'pending');
      await say(texts.myClubs);
      await press(data('Zebra'));
      await press(data(texts.withdraw));

      expect(shown()).toBe(texts.withdrawn);
      expect(await prisma.application.count()).toBe(0);
    });

    it('cannot take somebody else out of a club, and finishes a leave that Telegram interrupted', async () => {
      const id = await addClub('Zebra', 'approved');
      const other = await prisma.user.create({ data: { name: 'Other' } });
      await prisma.application.create({ data: { userId: other.id, clubId: id, message: '', status: 'approved' } });
      const update = pressUpdate(`mine:left:${id}`);
      telegram.answers = [{ status: 500 }];

      await send(app, update).expect(HttpStatus.INTERNAL_SERVER_ERROR);
      await send(second, update).expect(HttpStatus.OK);
      await press(`mine:left:${id}`);

      expect(shown()).toBe(texts.notMember);
      expect(await prisma.application.findMany()).toEqual([expect.objectContaining({ userId: other.id })]);
    });

    it('says that a club was deleted', async () => {
      const id = await addClub('Zebra', 'approved');
      await prisma.club.delete({ where: { id } });

      for (const action of ['open', 'leave']) {
        await press(`mine:${action}:${id}`);
        expect(shown()).toBe(texts.clubDeleted);
      }
    });
  });

  describe('profile', () => {
    const me = () => prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { interests: { orderBy: { id: 'asc' } } } });

    it('changes the city', async () => {
      await say(texts.profile);
      expect(shown()).toBe('Dana\nCity: not set\nInterests: English, Mafia');

      await press(data(texts.editCity));
      for (const wrong of ['A', 'x'.repeat(51)]) {
        await say(wrong);
        expect(shown()).toBe(texts.badCity);
      }
      await say('  Almaty ');

      expect(shown()).toContain('City: Almaty');
      expect((await me()).city).toBe('Almaty');
      await say('Astana');
      expect((await me()).city).toBe('Almaty');
    });

    it('changes the name, also in the club list that others see', async () => {
      await addClub('Zebra', 'host');
      const listed = async () => (await app.get(QueryBus).execute(new FindClubsQuery({}, userId))).items[0].organizer.name;
      expect(await listed()).toBe('Dana');
      await say(texts.profile);
      await press(data(texts.editName));
      expect(shown()).toBe(texts.askNewName);

      for (const wrong of ['A', 'x'.repeat(51), '   ']) {
        await say(wrong);
        expect(shown()).toBe(texts.badName);
      }
      await say(' Dana <b>K</b> ');

      expect(shown()).toMatch(/^Dana <b>K<\/b>\nCity/);
      expect((await me()).name).toBe('Dana <b>K</b>');
      expect(await listed()).toBe('Dana <b>K</b>');
      await say('Mira');
      expect((await me()).name).toBe('Dana <b>K</b>');
    });

    it('opens the menu instead of taking its button as a name', async () => {
      for (const button of [texts.find, texts.host, texts.myClubs, texts.profile]) {
        await press('me:name');
        await say(button);
      }

      expect((await me()).name).toBe('Dana');
    });

    it('changes the interests, starting from the current ones', async () => {
      await say(texts.profile);
      await press(data(texts.editInterestsButton));
      expect(labels()).toContain('✅ Mafia');

      await press(data('✅ Mafia'));
      expect(shown()).toBe(texts.editInterests);
      await press(data('✅ English'));
      await press(data(texts.done));
      expect(lastAnswer()).toBe(texts.chooseInterest);

      await press(data('Debate'));
      await press(data(texts.done), second);

      expect(shown()).toContain('Interests: Debate');
      expect((await me()).interests.map(({ name }) => name)).toEqual(['Debate']);
      expect((await me()).name).toBe('Dana');
    });

    it.each([
      ['/cancel', () => say('/cancel')],
      ['the expiry time', () => redis.del('telegram:session:42')],
      ['a menu button', () => say(texts.myClubs)],
    ])('forgets the question after %s', async (_case, stop) => {
      await press('me:city');
      await stop();
      await say('Almaty');

      expect((await me()).city).toBe('');
      expect(shown()).toBe(texts.unknown);
    });

    it('deletes the account after a confirmation, tells the members, and Start begins again', async () => {
      const clubId = await addClub('Zebra', 'host');
      const member = await addUser(101, 'Member');
      await prisma.application.create({ data: { userId: member.id, clubId, message: '', status: 'approved' } });
      await say(texts.profile);
      await press(data(texts.deleteAccount));
      expect(shown()).toBe(texts.confirmDelete);
      expect(await users()).toBe(2);

      const update = pressUpdate(data(texts.deleteYes));
      await send(app, update).expect(HttpStatus.OK);

      expect(await users()).toBe(1);
      expect(await prisma.club.count()).toBe(0);
      expect(telegram.sent.find((body) => body.text === texts.startAgain)?.reply_markup).toEqual({ remove_keyboard: true });
      await vi.waitFor(() => expect(telegram.sent).toContainEqual(expect.objectContaining({ chat_id: 101, text: texts.messages.club_deleted('Zebra') })));

      await press('me:deleted'); // an old button must not delete anybody else
      expect(await users()).toBe(1);
    });

    const users = () => prisma.user.count();
  });

  it('asks somebody without an account to press Start', async () => {
    await prisma.user.deleteMany();

    for (const text of [texts.myClubs, texts.profile]) {
      await say(text);
      expect(shown()).toBe(texts.startFirst);
    }
    for (const button of ['mine:page:0', 'me:city']) {
      await press(button);
      expect(lastAnswer()).toBe(texts.startFirst);
    }
  });
});
