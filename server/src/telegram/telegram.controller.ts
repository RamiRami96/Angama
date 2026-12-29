import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Update } from 'grammy/types';
import { TelegramUpdates } from './telegram.updates.js';
import { WebhookGuard } from './webhook.guard.js';

@Controller({ path: 'telegram', version: VERSION_NEUTRAL })
@ApiExcludeController()
@SkipThrottle() // all updates come from a few addresses of Telegram, so a limit for one address would stop everybody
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
