import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../queue/queue.service.js';

export const MAIL_QUEUE = 'mail';

type Mail = { to: string; subject: string; text: string };

@Injectable()
export class MailService implements OnModuleInit {
    private readonly logger = new Logger(MailService.name);

    constructor(private readonly queue: QueueService) {}

    async onModuleInit() {
        if (this.queue.enabled) await this.queue.consume(MAIL_QUEUE, (mail: Mail) => this.deliver(mail));
    }

    async send(to: string, subject: string, text: string) {
        const mail = { to, subject, text };

        if (!this.queue.enabled) return this.deliver(mail);

        await this.queue.publish(MAIL_QUEUE, mail).catch((error: Error) => this.logger.error(`Could not queue the mail to ${to}: ${error.message}`));
    }

    private async deliver({ to, subject, text }: Mail) {
        this.logger.log(`Mail to ${to}: ${subject}\n${text}`);
    }
}
