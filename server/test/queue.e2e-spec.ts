import { Logger } from '@nestjs/common';
import { connect } from 'amqplib';
import { randomUUID } from 'node:crypto';
import { catchSentryEvents, stopSentry } from './fake-sentry.js';
import { QueueService } from '../src/queue/queue.service.js';

describe('RabbitMQ queue (needs RabbitMQ on localhost:5672)', () => {
  const url = 'amqp://localhost:5672';
  let service: QueueService;
  let queue: string;

  beforeEach(() => {
    vi.stubEnv('RABBITMQ_URL', url);
    vi.stubEnv('QUEUE_RETRY_DELAY_MS', '200');
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    service = new QueueService();
    queue = `test-${randomUUID()}`;
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await service.onApplicationShutdown();

    const connection = await connect(url);
    const channel = await connection.createChannel();
    await channel.deleteQueue(queue);
    await channel.deleteQueue(`${queue}.retry.1`);
    await channel.deleteQueue(`${queue}.retry.2`);
    await channel.deleteQueue(`${queue}.dead`);
    await connection.close();
  });

  const deadMessages = async () => {
    const connection = await connect(url);
    const channel = await connection.createChannel();
    const messages: unknown[] = [];

    for (let message = await channel.get(`${queue}.dead`, { noAck: true }); message; message = await channel.get(`${queue}.dead`, { noAck: true })) {
      messages.push(JSON.parse(message.content.toString()));
    }

    await connection.close();

    return messages;
  };

  it('delivers a published message to the consumer', async () => {
    const handler = vi.fn(async () => undefined);
    await service.consume(queue, handler);

    await service.publish(queue, { hello: 'world' });

    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith({ hello: 'world' }));
  });

  it('tries a failed job again after a delay and stops retrying once it works', async () => {
    let calls = 0;
    const handler = vi.fn(async () => {
      if (++calls === 1) throw new Error('boom');
    });
    await service.consume(queue, handler);

    await service.publish(queue, { n: 1 });

    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(handler).toHaveBeenCalledTimes(2);
    expect(await deadMessages()).toEqual([]);
  });

  it('waits longer before each new attempt', async () => {
    const times: number[] = [];
    await service.consume(queue, async () => {
      times.push(Date.now());
      throw new Error('boom');
    });

    await service.publish(queue, { n: 1 });

    await vi.waitFor(() => expect(times).toHaveLength(3), { timeout: 5000 });
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(190);
    expect(times[2] - times[1]).toBeGreaterThanOrEqual(580);
  });

  it('moves a job to the dead queue after 3 attempts, and keeps going with the next job', async () => {
    const handler = vi.fn(async (message: { n: number }) => {
      if (message.n === 1) throw new Error('boom');
    });
    await service.consume(queue, handler);

    await service.publish(queue, { n: 1 });
    await service.publish(queue, { n: 2 });

    await vi.waitFor(async () => expect(await deadMessages()).toEqual([{ n: 1 }]), { timeout: 5000 });
    expect(handler.mock.calls.filter(([message]) => message.n === 1)).toHaveLength(3);
    expect(handler.mock.calls.filter(([message]) => message.n === 2)).toHaveLength(1);
  });

  it('tells Sentry once, after the last attempt, and not what is in the job', async () => {
    const events = catchSentryEvents();
    await service.consume(queue, async (message: { n: number }) => {
      if (message.n === 1) throw new Error('boom');
    });

    await service.publish(queue, { n: 1, text: 'private words' });
    await service.publish(queue, { n: 2 });

    await vi.waitFor(async () => expect(await deadMessages()).toHaveLength(1), { timeout: 5000 });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ tags: { queue }, exception: { values: [{ value: 'boom' }] } });
    expect(JSON.stringify(events)).not.toContain('private words');
    await stopSentry();
  });

  it('moves the dead messages back to the queue so they get another try', async () => {
    const handler = vi.fn(async () => undefined);
    await service.consume(queue, handler);
    await service.publish(`${queue}.dead`, { n: 1 });
    await service.publish(`${queue}.dead`, { n: 2 });

    await expect(service.replayDead(queue)).resolves.toBe(2);

    await vi.waitFor(() => expect(handler.mock.calls).toEqual([[{ n: 1 }], [{ n: 2 }]]), { timeout: 3000 });
    expect(await deadMessages()).toEqual([]);
  });

  it('leaves work for a second worker when the first one is busy', async () => {
    const busy = vi.fn(() => new Promise<void>(() => undefined)); // never finishes
    const second = vi.fn(async () => undefined);
    const secondWorker = new QueueService();
    await service.consume(queue, busy);

    try {
      for (let n = 1; n <= 15; n++) await service.publish(queue, { n });
      await secondWorker.consume(queue, second);

      await vi.waitFor(() => expect(second).toHaveBeenCalledTimes(5));
      expect(busy).toHaveBeenCalledTimes(10);
    } finally {
      await secondWorker.onApplicationShutdown();
    }
  });

  it('gets the job again when the connection drops in the middle of it', async () => {
    let finish = () => {};
    const handler = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    await service.consume(queue, handler);
    await service.publish(queue, { n: 1 });
    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(1));

    await (service as unknown as { connection: { close: () => Promise<void> } }).connection.close();
    finish(); // the old channel is closed, so this job cannot be acknowledged

    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(2), { timeout: 8000 });
    finish();
  });

  it('starts consuming again after the connection drops', async () => {
    const handler = vi.fn(async () => undefined);
    await service.consume(queue, handler);

    await (service as unknown as { connection: { close: () => Promise<void> } }).connection.close();
    await service.publish(queue, { after: 'drop' });

    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith({ after: 'drop' }), { timeout: 8000 });
  });

  it('starts consuming again when RabbitMQ closes only the channel', async () => {
    const handler = vi.fn(async () => undefined);
    await service.consume(queue, handler);

    // What RabbitMQ also does to a job without an answer for 30 minutes
    const channel = await (service as unknown as { channel: Promise<{ assertQueue: (name: string, options: object) => Promise<unknown> }> }).channel;
    await expect(channel.assertQueue(queue, { durable: false })).rejects.toThrow('PRECONDITION_FAILED');

    await vi.waitFor(() => service.publish(queue, { after: 'close' }));
    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith({ after: 'close' }), { timeout: 8000 });
  });

  it('does not lose a message that is published before the consumer is back, when RabbitMQ has lost its queues', async () => {
    const handler = vi.fn(async () => undefined);
    await service.consume(queue, handler);

    const connection = await connect(url);
    await (await connection.createChannel()).deleteQueue(queue);
    await connection.close();
    await (service as unknown as { connection: { close: () => Promise<void> } }).connection.close();
    await service.publish(queue, { after: 'loss' });

    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith({ after: 'loss' }), { timeout: 8000 });
  });
});
