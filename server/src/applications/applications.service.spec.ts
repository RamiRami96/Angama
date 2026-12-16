import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ApplicationsService } from './applications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('ApplicationsService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), $transaction: vi.fn() };
  let service: ApplicationsService;

  // values passed into the n-th $queryRaw call (the first argument is the SQL text)
  const valuesOf = (call: number) => prisma.$queryRaw.mock.calls[call].slice(1);

  beforeEach(() => {
    vi.resetAllMocks();
    // a transaction just runs its callback with the same mock (the real tx is a different connection)
    prisma.$transaction.mockImplementation(async (callback) => callback(prisma));
    service = new ApplicationsService(prisma as unknown as PrismaService);
  });

  describe('apply', () => {
    it('throws 404 when the club does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.apply('c1', 'u1', { message: 'hi' })).rejects.toThrow(NotFoundException);
    });

    it('throws 400 when the host applies to their own club', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'u1', isFull: false }]);

      await expect(service.apply('c1', 'u1', { message: 'hi' })).rejects.toThrow(BadRequestException);
    });

    it('throws 409 "This club is full" and does not insert', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', isFull: true }]);

      await expect(service.apply('c1', 'u1', { message: 'hi' })).rejects.toThrow('This club is full');
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('throws 400 when the club has already started and does not insert', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'host', isFull: false, hasStarted: true }]);

      await expect(service.apply('c1', 'u1', { message: 'hi' })).rejects.toThrow('This club has already started');
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('throws 409 when the user already applied', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'host', isFull: false }])
        .mockResolvedValueOnce([]);

      await expect(service.apply('c1', 'u1', { message: 'hi' })).rejects.toThrow('You already applied');
    });

    it('returns the created application', async () => {
      const application = { id: 'a1', userId: 'u1', clubId: 'c1', message: 'hi', status: 'pending' };
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'host', isFull: false }])
        .mockResolvedValueOnce([application]);

      await expect(service.apply('c1', 'u1', { message: 'hi' })).resolves.toEqual(application);
      expect(valuesOf(1)).toEqual(['u1', 'c1', 'hi']);
    });
  });

  describe('findRequests', () => {
    // what the SQL returns (flat) and what the service gives back (user nested)
    const items = [{ id: 'a1', clubId: 'c1', message: 'hi', userId: 'u2', userName: 'Gina', interests: ['English'] }];
    const nested = [
      { id: 'a1', clubId: 'c1', message: 'hi', user: { id: 'u2', name: 'Gina', interests: ['English'] } },
    ];

    it('throws 404 when the club does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.findRequests('c1', 'u1', undefined)).rejects.toThrow(NotFoundException);
    });

    it('throws 403 when the user is not the host', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ hostId: 'someone-else' }]);

      await expect(service.findRequests('c1', 'u1', undefined)).rejects.toThrow(ForbiddenException);
    });

    it('returns the first page with nextPage when there are more', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'u1' }])
        .mockResolvedValueOnce(items)
        .mockResolvedValueOnce([{ total: 7n }]);

      const result = await service.findRequests('c1', 'u1', undefined);

      expect(result).toEqual({ items: nested, nextPage: 2, total: 7 });
      expect(valuesOf(1)).toEqual(['c1', 5, 0]);
    });

    it('returns nextPage null on the last page and uses the right offset', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'u1' }])
        .mockResolvedValueOnce(items)
        .mockResolvedValueOnce([{ total: 7n }]);

      const result = await service.findRequests('c1', 'u1', '2');

      expect(result.nextPage).toBeNull();
      expect(valuesOf(1)).toEqual(['c1', 5, 5]);
    });

    it.each(['abc', '0', '-3'])('falls back to page 1 for page=%s', async (page) => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ hostId: 'u1' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ total: 0n }]);

      await service.findRequests('c1', 'u1', page);

      expect(valuesOf(1)).toEqual(['c1', 5, 0]);
    });
  });

  describe('review', () => {
    // 1st query: locks the club and reads the request; 2nd: seat count (approve only); last: the UPDATE
    const pending = { status: 'pending', clubId: 'c1', hostId: 'host' };
    const seats = (seatsTaken: number, seatsTotal: number) => [{ seatsTaken, seatsTotal }];

    it('throws 404 when the request does not exist', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.review('a1', 'host', { status: 'approved' })).rejects.toThrow(NotFoundException);
    });

    it('throws 403 when the user is not the host', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]);

      await expect(service.review('a1', 'stranger', { status: 'approved' })).rejects.toThrow(ForbiddenException);
    });

    it('throws 409 when the request was already reviewed', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ ...pending, status: 'approved' }]);

      await expect(service.review('a1', 'host', { status: 'declined' })).rejects.toThrow('Request already reviewed');
    });

    it('throws 409 when approving into a full club and does not update', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce(seats(5, 5));

      await expect(service.review('a1', 'host', { status: 'approved' })).rejects.toThrow('This club is full');
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    });

    it('counts seats for the request club after locking it', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce(seats(5, 5));

      await expect(service.review('a1', 'host', { status: 'approved' })).rejects.toThrow('This club is full');
      expect(valuesOf(0)).toEqual(['a1']);
      expect(valuesOf(1)).toEqual(['c1']);
    });

    it('still allows declining when the club is full, without counting seats', async () => {
      const updated = { id: 'a1', status: 'declined' };
      prisma.$queryRaw.mockResolvedValueOnce([pending]).mockResolvedValueOnce([updated]);

      await expect(service.review('a1', 'host', { status: 'declined' })).resolves.toEqual(updated);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    });

    it('approves a pending request when a seat is free', async () => {
      const updated = { id: 'a1', status: 'approved' };
      prisma.$queryRaw
        .mockResolvedValueOnce([pending])
        .mockResolvedValueOnce(seats(4, 5))
        .mockResolvedValueOnce([updated]);

      await expect(service.review('a1', 'host', { status: 'approved' })).resolves.toEqual(updated);
      expect(valuesOf(2)).toEqual(['approved', 'a1']);
    });

    it('throws 409 when the UPDATE matched nothing (someone reviewed it first)', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([pending])
        .mockResolvedValueOnce(seats(0, 5))
        .mockResolvedValueOnce([]);

      await expect(service.review('a1', 'host', { status: 'approved' })).rejects.toThrow('Request already reviewed');
    });

    it('runs every query inside the transaction', async () => {
      const tx = { $queryRaw: vi.fn().mockResolvedValueOnce([pending]).mockResolvedValueOnce([{ id: 'a1' }]) };
      prisma.$transaction.mockImplementation(async (callback) => callback(tx));

      await service.review('a1', 'host', { status: 'declined' });

      expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });
  });

  describe('withdraw', () => {
    it('throws 404 when nothing was deleted (not yours, not pending or unknown)', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.withdraw('a1', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('returns the deleted application', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'a1' }]);

      await expect(service.withdraw('a1', 'u1')).resolves.toEqual({ id: 'a1' });
      expect(valuesOf(0)).toEqual(['a1', 'u1']);
    });
  });

  describe('leave', () => {
    it('throws 404 when the user is not an approved member', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.leave('c1', 'u1')).rejects.toThrow('You are not a member of this club');
    });

    it('returns the deleted application', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ id: 'a1' }]);

      await expect(service.leave('c1', 'u1')).resolves.toEqual({ id: 'a1' });
      expect(valuesOf(0)).toEqual(['c1', 'u1']);
    });
  });
});
