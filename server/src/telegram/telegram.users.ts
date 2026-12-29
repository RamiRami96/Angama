import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export type TelegramUser = { id: string; name: string };

type NewTelegramUser = { telegramId: number; chatId: number; name: string };

@Injectable()
export class TelegramUsers {
    constructor(private readonly prisma: PrismaService) {}

    async find(telegramId: number): Promise<TelegramUser | undefined> {
        const rows = await this.prisma.$queryRaw<TelegramUser[]>`
            SELECT id, name FROM "User" WHERE "telegramId" = ${telegramId}
        `

        return rows[0];
    }

    // Safe to call again: a user who already exists is returned with their own name.
    // They have just written to the bot, so the bot can write to them.
    async create({ telegramId, chatId, name }: NewTelegramUser): Promise<TelegramUser> {
        const rows = await this.prisma.$queryRaw<TelegramUser[]>`
            INSERT INTO "User" (id, name, "telegramId", "telegramChatId")
            VALUES (gen_random_uuid(), ${name}, ${telegramId}, ${chatId})
            ON CONFLICT ("telegramId") DO UPDATE
            SET "telegramChatId" = EXCLUDED."telegramChatId", "telegramBlockedAt" = NULL
            RETURNING id, name
        `

        return rows[0];
    }
}
