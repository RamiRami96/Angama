import type { PrismaService } from '../prisma/prisma.service.js';
import { OutboxService } from './outbox.service.js';

describe('OutboxService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn() };
  let service: OutboxService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new OutboxService(prisma as unknown as PrismaService);
  });

  describe('add', () => {
    it('writes with the given transaction, not with the shared client', async () => {
      const tx = { $executeRaw: vi.fn() };

      await service.add('mail', { to: 'a@x.io' }, tx as never);

      expect(tx.$executeRaw).toHaveBeenCalledOnce();
      expect(tx.$executeRaw.mock.calls[0].slice(1)).toEqual(['mail', '{"to":"a@x.io"}', null]);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });
  });

  describe('once', () => {
    it('does the work and remembers the id', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);
      const work = vi.fn().mockResolvedValue(undefined);

      await service.once('m1', work);

      expect(work).toHaveBeenCalledOnce();
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['m1']);
    });

    it('skips a message that was already processed', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
      const work = vi.fn();

      await service.once('m1', work);

      expect(work).not.toHaveBeenCalled();
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('does not remember the id when the work fails, so a retry runs it again', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.once('m1', () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });
  });

  describe('handle', () => {
    it('runs the work once, like once()', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);
      const work = vi.fn().mockResolvedValue(undefined);

      await service.handle('send mail', { id: 'm1', traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01' }, work);

      expect(work).toHaveBeenCalledOnce();
      expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['m1']);
    });

    it('lets the error of the work through', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await expect(service.handle('send mail', { id: 'm1' }, () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    });
  });
});
