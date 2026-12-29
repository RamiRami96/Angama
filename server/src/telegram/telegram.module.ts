import { Module } from '@nestjs/common';
import { TelegramBot } from './telegram.bot.js';
import { TelegramController } from './telegram.controller.js';
import { TelegramUpdates } from './telegram.updates.js';

// Always loaded. TELEGRAM_BOT_ENABLED is checked in WebhookGuard, and the bot is created with the first update.
@Module({
    controllers: [TelegramController],
    providers: [TelegramBot, TelegramUpdates],
})
export class TelegramModule {}
