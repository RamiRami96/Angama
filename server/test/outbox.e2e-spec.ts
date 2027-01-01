import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { connect } from 'amqplib';
import { randomUUID } from 'node:crypto';
import { OutboxRelay } from '../src/outbox/outbox.relay.js';
import { OutboxService } from '../src/outbox/outbox.service.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { QueueService } from '../src/queue/queue.service.js';

describe('Outbox (e2e, needs RabbitMQ on localhost:5672)', () => {
  const url = 'amqp://localhost:5672';
  let prisma: PrismaService;
  let outbox: OutboxService;
  let relay: OutboxRelay;
  let queueService: QueueService;
  let queue: string;
  let moduleRef: Awaited<ReturnType<typeof compile>>;

  const compile = () => Test.createTestingModule({
    imports: [PrismaModule],
    providers: [QueueService, OutboxService, OutboxRelay],
  }).compile();

  const rows = (name: string) => prisma.$queryRaw<{ publishedAt: Date | null }[]>`SELECT "publishedAt" FROM "Outbox" WHERE queue = ${name}`;

  beforeEach(async () => {
    vi.stubEnv('RABBITMQ_URL', url);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    moduleRef = await compile();
    prisma = moduleRef.get(PrismaService);
    outbox = moduleRef.get(OutboxService);
    relay = moduleRef.get(OutboxRelay);
    queueService = moduleRef.get(QueueService);
    queue = `test-${randomUUID()}`;
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
    await prisma.$executeRaw`DELETE FROM "ProcessedMessage"`;
    await moduleRef.close();
    await prisma.$disconnect();

    const connection = await connect(url);
    const channel = await connection.createChannel();
    await channel.deleteQueue(queue);
    await connection.close();
  });

  it('does not keep the row when the transaction rolls back', async () => {
    await expect(prisma.$transaction(async (tx) => {
      await outbox.add(queue, { to: 'a@x.io' }, tx);
      throw new Error('rollback');
    })).rejects.toThrow('rollback');

    expect(await rows(queue)).toHaveLength(0);
  });

  it('hands waiting rows to RabbitMQ and marks them published', async () => {
    const received: unknown[] = [];
    await queueService.consume(queue, async (message) => { received.push(message); });
    await outbox.add(queue, { to: 'a@x.io' }, prisma);

    await relay.relay();

    await vi.waitFor(() => expect(received).toEqual([{ id: expect.any(String), data: { to: 'a@x.io' }, traceparent: null }]));
    expect((await rows(queue))[0].publishedAt).not.toBeNull();
  });

  it('keeps rows while RabbitMQ is unreachable and sends them once it is back', async () => {
    const received: unknown[] = [];
    await queueService.consume(queue, async (message) => { received.push(message); });
    await outbox.add(queue, { n: 1 }, prisma);

    vi.stubEnv('RABBITMQ_URL', 'amqp://localhost:5999');
    const offline = new OutboxRelay(prisma, new QueueService());
    await offline.relay();
    expect((await rows(queue))[0].publishedAt).toBeNull();

    await relay.relay();

    await vi.waitFor(() => expect(received).toHaveLength(1));
    expect((await rows(queue))[0].publishedAt).not.toBeNull();
  });

  it('runs the work once when the same message arrives twice', async () => {
    const work = vi.fn(async () => undefined);
    await queueService.consume(queue, (message: { id: string }) => outbox.once(message.id, work));

    await queueService.publish(queue, { id: 'same-id', data: {} });
    await queueService.publish(queue, { id: 'same-id', data: {} });
    await queueService.publish(queue, { id: 'other-id', data: {} });

    await vi.waitFor(async () => {
      const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`SELECT COUNT(*)::int AS count FROM "ProcessedMessage"`;
      expect(count).toBe(2);
    });
    expect(work).toHaveBeenCalledTimes(2);
  });
});
