import { Logger } from '@nestjs/common';
import type { QueueService } from '../queue/queue.service.js';
import { MAIL_QUEUE, MailService } from './mail.service.js';

describe('MailService', () => {
  const queue = { enabled: false, publish: vi.fn(), consume: vi.fn() };
  let log: ReturnType<typeof vi.spyOn>;
  let error: ReturnType<typeof vi.spyOn>;
  let service: MailService;

  beforeEach(() => {
    vi.resetAllMocks();
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    queue.publish.mockResolvedValue(undefined);
    queue.enabled = false;
    service = new MailService(queue as unknown as QueueService);
  });

  describe('without RabbitMQ', () => {
    it('sends the mail right away', async () => {
      await service.send('a@x.io', 'Hi', 'Text');

      expect(log).toHaveBeenCalledWith(expect.stringContaining('Mail to a@x.io: Hi'));
      expect(queue.publish).not.toHaveBeenCalled();
    });
  });

  describe('with RabbitMQ', () => {
    beforeEach(() => {
      queue.enabled = true;
    });

    it('puts the mail in the queue instead of sending it', async () => {
      await service.send('a@x.io', 'Hi', 'Text');

      expect(queue.publish).toHaveBeenCalledWith(MAIL_QUEUE, { to: 'a@x.io', subject: 'Hi', text: 'Text' });
      expect(log).not.toHaveBeenCalled();
    });

    it('does not fail the caller when the queue is unreachable, it logs the error', async () => {
      queue.publish.mockRejectedValueOnce(new Error('RabbitMQ is not connected'));

      await expect(service.send('a@x.io', 'Hi', 'Text')).resolves.toBeUndefined();
      expect(error).toHaveBeenCalledWith(expect.stringContaining('a@x.io'));
    });

    it('starts a consumer that sends the queued mail', async () => {
      await service.onModuleInit();

      const [queueName, handler] = queue.consume.mock.calls[0];
      await handler({ to: 'b@x.io', subject: 'Yo', text: 'Body' });

      expect(queueName).toBe(MAIL_QUEUE);
      expect(log).toHaveBeenCalledWith(expect.stringContaining('Mail to b@x.io: Yo'));
    });
  });
});
