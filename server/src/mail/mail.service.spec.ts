import { Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import type { OutboxService } from '../outbox/outbox.service.js';
import { MAIL_QUEUE, MailService } from './mail.service.js';

vi.mock('nodemailer', () => ({ createTransport: vi.fn() }));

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

  describe('with SMTP_URL', () => {
    const sendMail = vi.fn();
    let error: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      vi.stubEnv('SMTP_URL', 'smtp://localhost:2525');
      vi.mocked(createTransport).mockReturnValue({ sendMail } as never);
      error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      service = new MailService(outbox as unknown as OutboxService);
    });

    it('sends a real mail from MAIL_FROM instead of logging it', async () => {
      vi.stubEnv('MAIL_FROM', 'Angama <hello@angama.test>');

      await service.send('a@x.io', 'Hi', 'Text');

      expect(createTransport).toHaveBeenCalledWith('smtp://localhost:2525');
      expect(sendMail).toHaveBeenCalledWith({ from: 'Angama <hello@angama.test>', to: 'a@x.io', subject: 'Hi', text: 'Text' });
      expect(log).not.toHaveBeenCalled();
    });

    it('does not fail the request when the mail server is down and RabbitMQ is off', async () => {
      sendMail.mockRejectedValueOnce(new Error('connection refused'));

      await expect(service.send('a@x.io', 'Hi', 'Text')).resolves.toBeUndefined();
      expect(error).toHaveBeenCalledWith(expect.stringContaining('connection refused'));
    });

    it('does not wait for a slow mail server when RabbitMQ is off', async () => {
      sendMail.mockReturnValueOnce(new Promise(() => undefined)); // never answers

      await expect(service.send('a@x.io', 'Hi', 'Text')).resolves.toBeUndefined();
    });

    it('lets deliver throw, so the queue can retry the job', async () => {
      sendMail.mockRejectedValueOnce(new Error('connection refused'));

      await expect(service.deliver({ to: 'a@x.io', subject: 'Hi', text: 'Text' })).rejects.toThrow('connection refused');
    });
  });
});
