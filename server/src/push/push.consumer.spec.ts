import type { OutboxService } from '../outbox/outbox.service.js';
import type { QueueService } from '../queue/queue.service.js';
import { PushConsumer } from './push.consumer.js';
import { PUSH_QUEUE, PushService } from './push.service.js';

describe('PushConsumer', () => {
  const queue = { enabled: true, consume: vi.fn() };
  const outbox = { handle: vi.fn() };
  const push = { deliver: vi.fn() };
  let consumer: PushConsumer;

  beforeEach(() => {
    vi.resetAllMocks();
    queue.enabled = true;
    outbox.handle.mockImplementation((_name: string, _message: unknown, work: () => Promise<void>) => work());
    consumer = new PushConsumer(queue as unknown as QueueService, outbox as unknown as OutboxService, push as unknown as PushService);
  });

  it('does not start without RabbitMQ', async () => {
    queue.enabled = false;

    await consumer.onModuleInit();

    expect(queue.consume).not.toHaveBeenCalled();
  });

  it('delivers each message once', async () => {
    await consumer.onModuleInit();

    const [name, handler] = queue.consume.mock.calls[0];
    const message = { id: 'p1', data: { userId: 'u1', title: 'T', body: 'B' } };
    await handler(message);

    expect(name).toBe(PUSH_QUEUE);
    expect(outbox.handle).toHaveBeenCalledWith('send push', message, expect.any(Function));
    expect(push.deliver).toHaveBeenCalledWith(message.data);
  });
});
