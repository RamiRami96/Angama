import { ForbiddenException, INestApplication, NotFoundException } from '@nestjs/common';
import {
  AlreadyAppliedException, AlreadyReviewedException, ClubFullException, ClubStartedException, OwnClubException,
} from '../src/applications/applications.errors.js';
import { AlreadyHostingException, ClubInPastException } from '../src/clubs/clubs.errors.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { addClub, addUser, answer, applyTo, deleteClub, findClub, findClubs, findRequests, leave, withdraw } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

describe('Clubs and applications (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let host: string;
  let guest: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(() => closeTestApp(app));
  beforeEach(async () => {
    await resetDb(app);
    host = await addUser(app, 'Hosty');
    guest = await addUser(app, 'Guesty');
  });

  describe('creating a club', () => {
    it('makes the creator the host', async () => {
      const id = await addClub(app, host, { seatsTotal: 3 });

      expect(await findClub(app, host, id)).toMatchObject({
        seatsTotal: 3,
        seatsTaken: 0,
        myStatus: 'host',
        organizer: { id: host, name: 'Hosty' },
      });
    });

    it('lets a user host only one club', async () => {
      await addClub(app, host);

      await expect(addClub(app, host, { title: 'Second' })).rejects.toThrow(AlreadyHostingException);
    });

    it('refuses a start in the past', async () => {
      await expect(addClub(app, host, { startsAt: '2020-01-15T18:00:00.000Z' })).rejects.toThrow(ClubInPastException);

      expect(await prisma.club.count()).toBe(0);
    });

    it('lets only the host delete the club, and the club is gone afterwards', async () => {
      const club = await addClub(app, host);

      await expect(deleteClub(app, guest, club)).rejects.toThrow(NotFoundException);
      expect(await findClub(app, host, club)).toMatchObject({ id: club });

      await deleteClub(app, host, club);
      await expect(findClub(app, host, club)).rejects.toThrow(NotFoundException);
    });

    it('shows the club to another user with myStatus "none"', async () => {
      await addClub(app, host);

      expect((await findClubs(app, guest)).items).toEqual([expect.objectContaining({ myStatus: 'none' })]);
    });
  });

  describe('filtering by date', () => {
    it('includes the whole day, from midnight up to the next midnight', async () => {
      const times = {
        before: '2030-01-14T23:59:59.999Z',
        start: '2030-01-15T00:00:00.000Z',
        end: '2030-01-15T23:59:59.999Z',
        after: '2030-01-16T00:00:00.000Z',
      };

      for (const [title, startsAt] of Object.entries(times)) await addClub(app, await addUser(app), { title, startsAt });

      const titles = async (date?: string) => (await findClubs(app, guest, { date })).items.map((club) => club.title);

      expect(await titles('2030-01-15')).toEqual(['start', 'end']);
      expect(await titles()).toEqual(['before', 'start', 'end', 'after']);
    });
  });

  describe('applying', () => {
    it('creates a pending application', async () => {
      const club = await addClub(app, host);

      expect(await applyTo(app, guest, club)).toMatchObject({ status: 'pending', clubId: club, userId: guest });
      expect((await findClub(app, guest, club)).myStatus).toBe('pending');
    });

    it('refuses a second application to the same club', async () => {
      const club = await addClub(app, host);
      await applyTo(app, guest, club);

      await expect(applyTo(app, guest, club)).rejects.toThrow(AlreadyAppliedException);
    });

    it('refuses the host applying to their own club', async () => {
      const club = await addClub(app, host);

      await expect(applyTo(app, host, club)).rejects.toThrow(OwnClubException);
    });

    it('refuses a club that does not exist', async () => {
      await expect(applyTo(app, guest, 'no-such-club')).rejects.toThrow(NotFoundException);
    });

    it('refuses a club that has started', async () => {
      const club = await addClub(app, host);
      await prisma.club.update({ where: { id: club }, data: { startsAt: new Date(Date.now() - 60_000) } });

      await expect(applyTo(app, guest, club)).rejects.toThrow(ClubStartedException);
    });
  });

  describe('reviewing', () => {
    let club: string;
    let request: string;

    beforeEach(async () => {
      club = await addClub(app, host);
      request = (await applyTo(app, guest, club)).id;
    });

    it('lets the host list pending requests and approve one', async () => {
      expect(await findRequests(app, host, club)).toMatchObject({ total: 1, items: [{ id: request, user: { id: guest, name: 'Guesty' } }] });

      expect((await answer(app, host, request, 'approved')).status).toBe('approved');
      expect(await findClub(app, guest, club)).toMatchObject({ seatsTaken: 1, myStatus: 'approved' });
    });

    it('does not take a seat when the request is declined', async () => {
      await answer(app, host, request, 'declined');

      expect(await findClub(app, guest, club)).toMatchObject({ seatsTaken: 0, myStatus: 'declined' });
    });

    it('lets only the host review', async () => {
      await expect(answer(app, guest, request, 'approved')).rejects.toThrow(ForbiddenException);
      await expect(findRequests(app, guest, club)).rejects.toThrow(ForbiddenException);

      expect((await findClub(app, guest, club)).myStatus).toBe('pending');
    });

    it('refuses to review the same request twice', async () => {
      await answer(app, host, request, 'approved');

      await expect(answer(app, host, request, 'declined')).rejects.toThrow(AlreadyReviewedException);
    });

    it('reviews the same request only once when two answers arrive together', async () => {
      const results = await Promise.allSettled([answer(app, host, request, 'approved'), answer(app, host, request, 'declined')]);

      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      expect(results.find((result) => result.status === 'rejected')?.reason).toBeInstanceOf(AlreadyReviewedException);
    });
  });

  describe('when the club is full', () => {
    // Too small to create with the bot, but the shortest way to a full club.
    const addOneSeatClub = () => addClub(app, host, { seatsTotal: 1 });

    it('refuses new applications', async () => {
      const club = await addOneSeatClub();
      await answer(app, host, (await applyTo(app, guest, club)).id, 'approved');

      await expect(applyTo(app, await addUser(app), club)).rejects.toThrow(ClubFullException);
    });

    it('refuses to approve one more request than there are seats', async () => {
      const club = await addOneSeatClub();
      const first = await applyTo(app, guest, club);
      const second = await applyTo(app, await addUser(app), club);

      await answer(app, host, first.id, 'approved');
      await expect(answer(app, host, second.id, 'approved')).rejects.toThrow(ClubFullException);
    });

    it('frees the seat when a member leaves', async () => {
      const club = await addOneSeatClub();
      await answer(app, host, (await applyTo(app, guest, club)).id, 'approved');

      await leave(app, guest, club);

      expect((await findClub(app, host, club)).seatsTaken).toBe(0);
      await applyTo(app, await addUser(app), club);
    });

    it('never approves more requests than there are seats, even when they arrive together', async () => {
      const club = await addClub(app, host, { seatsTotal: 3 });
      const requests: string[] = [];
      for (let i = 0; i < 25; i++) requests.push((await applyTo(app, await addUser(app), club)).id);

      const results = await Promise.allSettled(requests.map((id) => answer(app, host, id, 'approved')));

      expect(await prisma.application.count({ where: { clubId: club, status: 'approved' } })).toBe(3);
      const refused = results.filter((result) => result.status === 'rejected');
      expect(refused).toHaveLength(22);
      expect(refused.filter(({ reason }) => !(reason instanceof ClubFullException))).toEqual([]);
    });
  });

  describe('withdrawing', () => {
    it('does not remove an approved application', async () => {
      const club = await addClub(app, host);
      const { id } = await applyTo(app, guest, club);
      await answer(app, host, id, 'approved');

      await expect(withdraw(app, guest, id)).rejects.toThrow(NotFoundException);
      expect((await findClub(app, guest, club)).myStatus).toBe('approved');
    });

    it('lets the owner withdraw a pending application and apply again', async () => {
      const club = await addClub(app, host);
      const { id } = await applyTo(app, guest, club);

      await withdraw(app, guest, id);

      expect((await applyTo(app, guest, club)).status).toBe('pending');
    });
  });
});
