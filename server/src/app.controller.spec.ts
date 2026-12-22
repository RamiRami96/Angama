import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import type { PrismaService } from './prisma/prisma.service.js';

describe('AppController', () => {
  const prisma = { $queryRaw: vi.fn() };
  let appController: AppController;

  beforeEach(() => {
    vi.resetAllMocks();
    appController = new AppController(new AppService(), prisma as unknown as PrismaService);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('metrics', () => {
    const res = { type: vi.fn() };

    it('shows how old the oldest unpublished outbox row is', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ age: 42 }]);

      await expect(appController.metrics(res as never)).resolves.toContain('outbox_oldest_unpublished_seconds 42');
    });

    it('still answers when the database does not', async () => {
      prisma.$queryRaw.mockReturnValueOnce(Promise.reject(new Error('down')));

      await expect(appController.metrics(res as never)).resolves.toContain('outbox_oldest_unpublished_seconds 0');
    });
  });

  describe('health', () => {
    it('says ok while the database answers', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);

      await expect(appController.health()).resolves.toEqual({ status: 'ok' });
    });

    it('fails when the database does not answer', async () => {
      prisma.$queryRaw.mockRejectedValueOnce(new Error('connection refused'));

      await expect(appController.health()).rejects.toThrow('connection refused');
    });
  });
});
