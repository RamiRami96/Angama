import { Logger } from '@nestjs/common';
import type { OutboxService } from '../outbox/outbox.service.js';
import { MAIL_QUEUE, MailService } from './mail.service.js';

describe('MailService', () => {
  const outbox = { add: vi.fn() };
  let log: ReturnType<typeof vi.spyOn>;
  let service: MailService;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    service = new MailService(outbox as unknown as OutboxService);
  });

  it('sends the mail right away without RabbitMQ', async () => {
    await service.send('a@x.io', 'Hi', 'Text');

    expect(log).toHaveBeenCalledWith(expect.stringContaining('Mail to a@x.io: Hi'));
    expect(outbox.add).not.toHaveBeenCalled();
  });

  it('writes the mail to the outbox in the given transaction with RabbitMQ', async () => {
    vi.stubEnv('RABBITMQ_URL', 'amqp://localhost');
    const tx = {} as never;

    await service.send('a@x.io', 'Hi', 'Text', tx);

    expect(outbox.add).toHaveBeenCalledWith(MAIL_QUEUE, { to: 'a@x.io', subject: 'Hi', text: 'Text' }, tx);
    expect(log).not.toHaveBeenCalled();
  });
});
