import { Module } from '@nestjs/common';
import { ClubsController } from './clubs.controller.js';
import { CommandHandlers } from './commands/index.js';
import { QueryHandlers } from './queries/index.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { TelegramMessagesModule } from '../telegram/telegram-messages.module.js';

@Module({
  imports: [PrismaModule, TelegramMessagesModule],
  controllers: [ClubsController],
  providers: [...CommandHandlers, ...QueryHandlers],
})
export class ClubsModule {}
