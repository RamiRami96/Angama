import { Module } from '@nestjs/common';
import { OutboxService } from '../outbox/outbox.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PushService } from './push.service.js';

@Module({
  imports: [PrismaModule],
  providers: [PushService, OutboxService],
  exports: [PushService],
})
export class PushModule {}
