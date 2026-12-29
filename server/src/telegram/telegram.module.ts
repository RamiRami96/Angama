import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { FindClubs } from './find-clubs.js';
import { SignUp } from './sign-up.js';
import { TelegramBot } from './telegram.bot.js';
import { TelegramController } from './telegram.controller.js';
import { TelegramUpdates } from './telegram.updates.js';
import { TelegramUsers } from './telegram.users.js';

// Always loaded. TELEGRAM_BOT_ENABLED is checked in WebhookGuard, and the bot is created with the first update.
@Module({
    imports: [PrismaModule],
    controllers: [TelegramController],
    providers: [FindClubs, SignUp, TelegramBot, TelegramUpdates, TelegramUsers],
})
export class TelegramModule {}
