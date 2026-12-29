import { CanActivate, ExecutionContext, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

const hash = (text: string) => createHash('sha256').update(text).digest();

@Injectable()
export class WebhookGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        if (process.env.TELEGRAM_BOT_ENABLED !== 'true') throw new NotFoundException();

        const secret = context.switchToHttp().getRequest<Request>().header('x-telegram-bot-api-secret-token') ?? '';

        // Hashes have the same length, which timingSafeEqual needs.
        if (!timingSafeEqual(hash(secret), hash(process.env.TELEGRAM_WEBHOOK_SECRET as string))) throw new UnauthorizedException();

        return true;
    }
}
