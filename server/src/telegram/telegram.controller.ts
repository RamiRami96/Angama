import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import type { Update } from 'grammy/types';
import { TelegramUpdates } from './telegram.updates.js';
import { WebhookGuard } from './webhook.guard.js';

@Controller('telegram')
@UseGuards(WebhookGuard)
export class TelegramController {
    constructor(private readonly updates: TelegramUpdates) {}

    // Any answer except 2xx makes Telegram send the update again.
    @Post('webhook')
    @HttpCode(HttpStatus.OK)
    async webhook(@Body() update: Update): Promise<void> {
        await this.updates.handle(update);
    }
}
