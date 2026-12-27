import { Injectable, Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { Db, OutboxService } from '../outbox/outbox.service.js';

export const MAIL_QUEUE = 'mail';

export type Mail = { to: string; subject: string; text: string };

@Injectable()
export class MailService {
    private readonly logger = new Logger(MailService.name);

    private readonly transport = process.env.SMTP_URL ? createTransport(process.env.SMTP_URL) : undefined;

    constructor(private readonly outbox: OutboxService) {}

    async send(to: string, subject: string, text: string, db?: Db) {
        const mail = { to, subject, text };

        if (!process.env.RABBITMQ_URL) {
            // Not awaited: the callers are inside a transaction, and a slow mail server would make it time out.
            this.deliver(mail).catch((error: Error) => this.logger.error(`Could not send the mail to ${to}: ${error.message || error}`));
            return;
        }

        await this.outbox.add(MAIL_QUEUE, mail, db);
    }

    async deliver({ to, subject, text }: Mail) {
        if (!this.transport) {
            this.logger.log(`Mail to ${to}: ${subject}\n${text}`);
            return;
        }

        await this.transport.sendMail({ from: process.env.MAIL_FROM ?? 'Angama <no-reply@angama.local>', to, subject, text });
    }
}
