import { Injectable, Logger } from '@nestjs/common';
import { Db, OutboxService } from '../outbox/outbox.service.js';

export const MAIL_QUEUE = 'mail';

export type Mail = { to: string; subject: string; text: string };

@Injectable()
export class MailService {
    private readonly logger = new Logger(MailService.name);

    constructor(private readonly outbox: OutboxService) {}

    async send(to: string, subject: string, text: string, db?: Db) {
        const mail = { to, subject, text };

        if (!process.env.RABBITMQ_URL) return this.deliver(mail);

        await this.outbox.add(MAIL_QUEUE, mail, db);
    }

    async deliver({ to, subject, text }: Mail) {
        this.logger.log(`Mail to ${to}: ${subject}\n${text}`);
    }
}
