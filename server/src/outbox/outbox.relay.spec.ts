import { Logger } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { QueueService } from '../queue/queue.service.js';
import { OutboxRelay } from './outbox.relay.js';

describe('OutboxRelay', () => {
  const tx = { $queryRaw: vi.fn(), $executeRaw: vi.fn() };
  const prisma = { $transaction: vi.fn() };
  const queue = { enabled: true, publish: vi.fn() };
  let relay: OutboxRelay;

  beforeEach(() => {
    vi.resetAllMocks();
    queue.enabled = true;
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    prisma.$transaction.mockImplementation(async (callback) => callback(tx));
    relay = new OutboxRelay(prisma as unknown as PrismaService, queue as unknown as QueueService);
  });

  it('publishes each waiting row with its id and marks them published', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'o1', queue: 'mail', payload: { to: 'a' }, traceparent: '00-t1-s1-01' }, { id: 'o2', queue: 'mail', payload: { to: 'b' }, traceparent: null }]);

    await relay.relay();

    expect(queue.publish).toHaveBeenNthCalledWith(1, 'mail', { id: 'o1', data: { to: 'a' }, traceparent: '00-t1-s1-01' });
    expect(queue.publish).toHaveBeenNthCalledWith(2, 'mail', { id: 'o2', data: { to: 'b' }, traceparent: null });
    expect(tx.$executeRaw.mock.calls[0][1]).toEqual(['o1', 'o2']);
  });

  it('marks nothing when publishing fails, so the rows are sent again later', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'o1', queue: 'mail', payload: {} }]);
    queue.publish.mockRejectedValueOnce(new Error('down'));
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    await relay.relay();

    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('does nothing without RabbitMQ', async () => {
    queue.enabled = false;

    await relay.relay();

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
