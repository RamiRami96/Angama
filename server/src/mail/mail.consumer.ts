import { Injectable, OnModuleInit } from '@nestjs/common';
import { OutboxService } from '../outbox/outbox.service.js';
import { QueueService } from '../queue/queue.service.js';
import { MAIL_QUEUE, Mail, MailService } from './mail.service.js';

@Injectable()
export class MailConsumer implements OnModuleInit {
    constructor(
        private readonly queue: QueueService,
        private readonly outbox: OutboxService,
        private readonly mail: MailService,
    ) {}

    async onModuleInit() {
        if (!this.queue.enabled) return;

        await this.queue.consume(MAIL_QUEUE, (message: { id: string; data: Mail; traceparent?: string }) =>
            this.outbox.handle('send mail', message, () => this.mail.deliver(message.data)),
        );
    }
}
