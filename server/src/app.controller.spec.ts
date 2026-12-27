import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { GracefulShutdown } from './common/graceful-shutdown.js';
import type { PrismaService } from './prisma/prisma.service.js';

describe('AppController', () => {
  const prisma = { $queryRaw: vi.fn(), pool: { totalCount: 10, idleCount: 0, waitingCount: 3 } };
  let shutdown: { shuttingDown: boolean };
  let appController: AppController;

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$queryRaw.mockResolvedValue([]);
    shutdown = { shuttingDown: false };
    appController = new AppController(new AppService(), prisma as unknown as PrismaService, shutdown as GracefulShutdown);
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

    it('shows the connections of the pool and who waits for one', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ age: 0 }]);

      const text = await appController.metrics(res as never);

      expect(text).toContain('db_pool_connections{state="total"} 10');
      expect(text).toContain('db_pool_connections{state="idle"} 0');
      expect(text).toContain('db_pool_connections{state="waiting"} 3');
    });

    it('shows the oldest transaction and the dead rows of each table', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ age: 0 }]).mockResolvedValueOnce([{ age: 7 }]).mockResolvedValueOnce([{ name: 'Outbox', dead: 12 }]);

      const text = await appController.metrics(res as never);

      expect(text).toContain('db_oldest_transaction_seconds 7');
      expect(text).toContain('db_dead_rows{table="Outbox"} 12');
    });

    it('shows how many connections PostgreSQL has and allows', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ used: 41, max: 100 }]);

      const text = await appController.metrics(res as never);

      expect(text).toContain('db_connections{state="used"} 41');
      expect(text).toContain('db_connections{state="max"} 100');
    });

    it('still answers when the database does not', async () => {
      prisma.$queryRaw.mockImplementation(() => Promise.reject(new Error('down')));

      await expect(appController.metrics(res as never)).resolves.toContain('outbox_oldest_unpublished_seconds 0');
    });
  });

  describe('live', () => {
    it('says ok without asking the database, so an outage there does not restart every server', () => {
      expect(appController.live()).toEqual({ status: 'ok' });
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
    });
  });

  describe('ready', () => {
    it('says ok while the database answers', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);

      await expect(appController.ready()).resolves.toEqual({ status: 'ok' });
    });

    it('fails when the database does not answer', async () => {
      prisma.$queryRaw.mockRejectedValueOnce(new Error('connection refused'));

      await expect(appController.ready()).rejects.toThrow('connection refused');
    });

    it('fails while the server shuts down, though the database answers', async () => {
      shutdown.shuttingDown = true;

      await expect(appController.ready()).rejects.toThrow('The server is shutting down');
    });
  });
});
