import { Logger } from '@nestjs/common';
import type { OutboxService } from '../outbox/outbox.service.js';
import type { QueueService } from '../queue/queue.service.js';
import { MailConsumer } from './mail.consumer.js';
import { MAIL_QUEUE, MailService } from './mail.service.js';

describe('MailConsumer', () => {
  const queue = { enabled: true, consume: vi.fn() };
  const outbox = { once: vi.fn() };
  const mail = { deliver: vi.fn() };
  let consumer: MailConsumer;

  beforeEach(() => {
    vi.resetAllMocks();
    queue.enabled = true;
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    outbox.once.mockImplementation((_id: string, work: () => Promise<void>) => work());
    consumer = new MailConsumer(queue as unknown as QueueService, outbox as unknown as OutboxService, mail as unknown as MailService);
  });

  it('does not start without RabbitMQ', async () => {
    queue.enabled = false;

    await consumer.onModuleInit();

    expect(queue.consume).not.toHaveBeenCalled();
  });

  it('delivers each message once, keyed by its id', async () => {
    await consumer.onModuleInit();

    const [name, handler] = queue.consume.mock.calls[0];
    await handler({ id: 'm1', data: { to: 'b@x.io', subject: 'Yo', text: 'Body' } });

    expect(name).toBe(MAIL_QUEUE);
    expect(outbox.once).toHaveBeenCalledWith('m1', expect.any(Function));
    expect(mail.deliver).toHaveBeenCalledWith({ to: 'b@x.io', subject: 'Yo', text: 'Body' });
  });
});
