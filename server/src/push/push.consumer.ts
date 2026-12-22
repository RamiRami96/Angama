import { Injectable, OnModuleInit } from '@nestjs/common';
import { OutboxService } from '../outbox/outbox.service.js';
import { QueueService } from '../queue/queue.service.js';
import { PUSH_QUEUE, Push, PushService } from './push.service.js';

@Injectable()
export class PushConsumer implements OnModuleInit {
    constructor(
        private readonly queue: QueueService,
        private readonly outbox: OutboxService,
        private readonly push: PushService,
    ) {}

    async onModuleInit() {
        if (!this.queue.enabled) return;

        await this.queue.consume(PUSH_QUEUE, (message: { id: string; data: Push; traceparent?: string }) =>
            this.outbox.handle('send push', message, () => this.push.deliver(message.data)),
        );
    }
}
