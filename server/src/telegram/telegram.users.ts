import { BadRequestException, Injectable } from '@nestjs/common';
import { length } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';

export type TelegramUser = { id: string; name: string };

export type Interest = { id: number; name: string };

type NewTelegramUser = { telegramId: number; chatId: number; name: string; interestIds: number[] };

// The same rule as in RegisterDto
export const isValidName = (name: string) => length(name, 2, 50);

@Injectable()
export class TelegramUsers {
    constructor(private readonly prisma: PrismaService) {}

    async find(telegramId: number): Promise<TelegramUser | undefined> {
        const rows = await this.prisma.$queryRaw<TelegramUser[]>`
            SELECT id, name FROM "User" WHERE "telegramId" = ${telegramId}
        `

        return rows[0];
    }

    // The user has just written to the bot, so the bot can write to them.
    async comeBack(telegramId: number, chatId: number): Promise<TelegramUser | undefined> {
        const rows = await this.prisma.$queryRaw<TelegramUser[]>`
            UPDATE "User" SET "telegramChatId" = ${chatId}, "telegramBlockedAt" = NULL
            WHERE "telegramId" = ${telegramId}
            RETURNING id, name
        `

        return rows[0];
    }

    // Safe to call again: a user who already exists is returned with their own name.
    async create({ telegramId, chatId, name, interestIds }: NewTelegramUser): Promise<TelegramUser> {
        if (!isValidName(name)) throw new BadRequestException('The name must have 2 to 50 characters');

        const rows = await this.prisma.$queryRaw<TelegramUser[]>`
            WITH chosen AS (
                SELECT id FROM "Interest" WHERE id = ANY(${interestIds})
            ),
            saved AS (
                INSERT INTO "User" (id, name, "telegramId", "telegramChatId")
                SELECT gen_random_uuid(), ${name}, ${telegramId}, ${chatId}
                WHERE EXISTS (SELECT 1 FROM chosen)
                ON CONFLICT ("telegramId") DO UPDATE
                SET "telegramChatId" = EXCLUDED."telegramChatId", "telegramBlockedAt" = NULL
                RETURNING id, name
            ),
            linked AS (
                INSERT INTO "_InterestToUser" ("A", "B")
                SELECT chosen.id, saved.id FROM chosen, saved
                ON CONFLICT DO NOTHING
            )
            SELECT id, name FROM saved
        `

        if (!rows[0]) throw new BadRequestException('Choose at least one interest');

        return rows[0];
    }

    async interests(): Promise<Interest[]> {
        return this.prisma.$queryRaw<Interest[]>`SELECT id, name FROM "Interest" ORDER BY id`;
    }
}
