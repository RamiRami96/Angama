import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { RequestDetailsService } from './applications/request-details.js';
import { validateWorkerEnv } from './config/validate-env.js';
import { CleanupService } from './jobs/cleanup.service.js';
import { MailConsumer } from './mail/mail.consumer.js';
import { MailService } from './mail/mail.service.js';
import { MetricsServer } from './metrics/metrics.server.js';
import { OutboxRelay } from './outbox/outbox.relay.js';
import { OutboxService } from './outbox/outbox.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PushConsumer } from './push/push.consumer.js';
import { PushService } from './push/push.service.js';
import { QueueService } from './queue/queue.service.js';
import { Reminders } from './telegram/reminders.js';
import { TelegramConsumer } from './telegram/telegram.consumer.js';
import { TelegramMessages } from './telegram/telegram.messages.js';

@Module({
  imports: [ConfigModule.forRoot({ validate: validateWorkerEnv }), ScheduleModule.forRoot(), PrismaModule],
  providers: [QueueService, OutboxService, OutboxRelay, MailService, MailConsumer, PushService, PushConsumer, TelegramMessages, RequestDetailsService, TelegramConsumer, Reminders, CleanupService, MetricsServer],
})
export class WorkerModule {}
