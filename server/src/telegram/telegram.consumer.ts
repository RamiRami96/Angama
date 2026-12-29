import { Injectable, OnModuleInit } from '@nestjs/common';
import { OutboxService } from '../outbox/outbox.service.js';
import { QueueService } from '../queue/queue.service.js';
import { isBotOn, TELEGRAM_QUEUE, TelegramMessage, TelegramMessages } from './telegram.messages.js';

@Injectable()
export class TelegramConsumer implements OnModuleInit {
    constructor(
        private readonly queue: QueueService,
        private readonly outbox: OutboxService,
        private readonly messages: TelegramMessages,
    ) {}

    async onModuleInit() {
        if (!this.queue.enabled || !isBotOn()) return;

        await this.queue.consume(TELEGRAM_QUEUE, (message: { id: string; data: TelegramMessage; traceparent?: string }) =>
            this.outbox.handle('send telegram message', message, () => this.messages.deliver(message.data)),
        );
    }
}
