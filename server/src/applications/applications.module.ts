import { Module } from '@nestjs/common';
import { CommandHandlers } from './commands/index.js';
import { QueryHandlers } from './queries/index.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PushModule } from '../push/push.module.js';
import { TelegramMessagesModule } from '../telegram/telegram-messages.module.js';

@Module({
  imports: [PrismaModule, PushModule, TelegramMessagesModule],
  providers: [...CommandHandlers, ...QueryHandlers],
})
export class ApplicationsModule {}
