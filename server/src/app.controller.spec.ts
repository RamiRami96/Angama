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
