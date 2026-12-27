import { Logger } from '@nestjs/common';
import type { CacheService } from '../cache/cache.service.js';
import type { PrismaService } from './prisma.service.js';
import { ReadService } from './read.service.js';
import type { ReplicaService } from './replica.service.js';

describe('ReadService', () => {
  const primary = { name: 'primary', $queryRaw: vi.fn() };
  const replica = { name: 'replica', enabled: true, $queryRaw: vi.fn() };
  const cache = { changedRecently: vi.fn() };
  let service: ReadService;

  // Where PostgreSQL has written to, and how far the replica has come
  const positions = (written: number, replayed: number | null, standby = true) => {
    primary.$queryRaw.mockResolvedValue([{ written }]);
    replica.$queryRaw.mockResolvedValue([{ standby, replayed }]);
  };
  const usedDb = () => service.read('u1', async (db) => (db as unknown as { name: string }).name);

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    replica.enabled = true;
    cache.changedRecently.mockResolvedValue(false);
    service = new ReadService(primary as unknown as PrismaService, replica as unknown as ReplicaService, cache as unknown as CacheService);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reads from the primary when there is no replica, without asking Redis', async () => {
    replica.enabled = false;
    await service.onModuleInit();

    expect(await usedDb()).toBe('primary');
    expect(cache.changedRecently).not.toHaveBeenCalled();
  });

  it('reads from a replica that is up to date', async () => {
    positions(100, 100);
    await service.check();

    expect(await usedDb()).toBe('replica');
  });

  it('reads from the primary when this data was changed a moment ago', async () => {
    positions(100, 100);
    await service.check();
    cache.changedRecently.mockResolvedValue(true);

    expect(await usedDb()).toBe('primary');
    expect(cache.changedRecently).toHaveBeenCalledWith('u1');
  });

  it('leaves a replica that is 2 seconds behind, and comes back when it catches up', async () => {
    positions(100, 100);
    await service.check();

    positions(200, 150);
    await service.check();
    await vi.advanceTimersByTimeAsync(1000);
    await service.check();
    expect(await usedDb()).toBe('replica');

    await vi.advanceTimersByTimeAsync(1000);
    await service.check();
    expect(await usedDb()).toBe('primary');

    positions(300, 300);
    await service.check();
    expect(await usedDb()).toBe('replica');
  });

  it('does not take a busy replica for a late one: it only has to reach what was written before', async () => {
    for (let second = 0; second < 5; second++) {
      positions(second * 100 + 50, second * 100);
      await service.check();
      await vi.advanceTimersByTimeAsync(1000);
    }

    expect(await usedDb()).toBe('replica');
  });

  it('reads from the primary when the replica does not answer', async () => {
    positions(100, 100);
    await service.check();
    replica.$queryRaw.mockRejectedValue(new Error('ECONNREFUSED'));
    await service.check();

    expect(await usedDb()).toBe('primary');
  });

  it('does not use a replica that was promoted, because it no longer follows the primary', async () => {
    positions(100, 100, false);
    await service.check();

    expect(await usedDb()).toBe('primary');
  });

  it('repeats a read on the primary when the replica breaks it off', async () => {
    positions(100, 100);
    await service.check();
    const work = vi.fn().mockRejectedValueOnce(new Error('canceling statement due to conflict with recovery')).mockResolvedValueOnce('answer');

    expect(await service.read('u1', work)).toBe('answer');
    expect(work.mock.calls).toEqual([[replica], [primary]]);
  });

  it('does not repeat a slow query, which would only load the primary too', async () => {
    positions(100, 100);
    await service.check();
    const work = vi.fn().mockRejectedValue(Object.assign(new Error('slow'), { code: '57014' }));

    await expect(service.read('u1', work)).rejects.toThrow('slow');
    expect(work).toHaveBeenCalledOnce();
  });
});
