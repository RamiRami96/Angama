import { Module } from '@nestjs/common';
import { OutboxService } from '../outbox/outbox.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TelegramMessages } from './telegram.messages.js';

// Apart from TelegramModule, because the club and request modules need only this.
@Module({
    imports: [PrismaModule],
    providers: [TelegramMessages, OutboxService],
    exports: [TelegramMessages],
})
export class TelegramMessagesModule {}
