import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { validateEnv } from './config/validate-env.js';
import { CleanupService } from './jobs/cleanup.service.js';
import { MailConsumer } from './mail/mail.consumer.js';
import { MailService } from './mail/mail.service.js';
import { OutboxRelay } from './outbox/outbox.relay.js';
import { OutboxService } from './outbox/outbox.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PushConsumer } from './push/push.consumer.js';
import { PushService } from './push/push.service.js';
import { QueueService } from './queue/queue.service.js';

@Module({
  imports: [ConfigModule.forRoot({ validate: validateEnv }), ScheduleModule.forRoot(), PrismaModule],
  providers: [QueueService, OutboxService, OutboxRelay, MailService, MailConsumer, PushService, PushConsumer, CleanupService],
})
export class WorkerModule {}
