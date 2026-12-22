import { Logger } from '@nestjs/common';
import { connect } from 'amqplib';
import { randomUUID } from 'node:crypto';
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
    await channel.deleteQueue(`${queue}.retry`);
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

  it('starts consuming again after the connection drops', async () => {
    const handler = vi.fn(async () => undefined);
    await service.consume(queue, handler);

    await (service as unknown as { connection: { close: () => Promise<void> } }).connection.close();
    await service.publish(queue, { after: 'drop' });

    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith({ after: 'drop' }), { timeout: 8000 });
  });
});
