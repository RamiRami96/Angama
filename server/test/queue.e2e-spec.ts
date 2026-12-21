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
    await channel.deleteQueue(`${queue}.dead`);
    await connection.close();
  });

  it('delivers a published message to the consumer', async () => {
    const handler = vi.fn(async () => undefined);
    await service.consume(queue, handler);

    await service.publish(queue, { hello: 'world' });

    await vi.waitFor(() => expect(handler).toHaveBeenCalledWith({ hello: 'world' }));
  });

  it('moves a message to the dead queue when the consumer fails, and keeps going', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const handler = vi.fn(async (message: { n: number }) => {
      if (message.n === 1) throw new Error('boom');
    });
    await service.consume(queue, handler);

    await service.publish(queue, { n: 1 });
    await service.publish(queue, { n: 2 });

    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(2));
    const connection = await connect(url);
    const channel = await connection.createChannel();
    await vi.waitFor(async () => {
      const dead = await channel.get(`${queue}.dead`, { noAck: true });
      expect(dead && JSON.parse(dead.content.toString())).toEqual({ n: 1 });
    });
    await connection.close();
  });
});
