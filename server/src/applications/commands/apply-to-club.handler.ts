import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Application } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PushService } from '../../push/push.service.js';
import { RequestsStream } from '../requests.stream.js';
import { ApplyToClubCommand } from './apply-to-club.command.js';

@CommandHandler(ApplyToClubCommand)
export class ApplyToClubHandler implements ICommandHandler<ApplyToClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
        private readonly stream: RequestsStream,
        private readonly push: PushService,
    ) {}

    async execute({ clubId, userId, message }: ApplyToClubCommand): Promise<Application> {
        const clubs = await this.prisma.$queryRaw<{ hostId: string, title: string, isFull: boolean }[]>`
            SELECT c."hostId", c.title,
                   c."seatsTotal" <= (
                    SELECT COUNT(*) FROM "Application" a
                    WHERE a."clubId" = c.id AND a.status = 'approved'
                    ) AS "isFull"
            FROM "Club" c
            WHERE c.id = ${clubId}
        `

        const club = clubs[0]

        if (!club) throw new NotFoundException('Club not found');
        if (club.hostId === userId) throw new BadRequestException('You host this club');
        if (club.isFull) throw new ConflictException('This club is full');

        const rows = await this.prisma.$queryRaw<Application[]>`
            WITH created AS (
                INSERT INTO "Application" (id, "userId", "clubId", message)
                VALUES (gen_random_uuid(), ${userId}, ${clubId}, ${message})
                ON CONFLICT ("userId", "clubId") DO NOTHING
                RETURNING *
            ),
            notified AS (
                INSERT INTO "Notification" (id, "userId", type, data)
                SELECT gen_random_uuid(), ${club.hostId}::text, 'request_received',
                       jsonb_build_object('requestId', id, 'clubId', "clubId", 'clubTitle', ${club.title}::text)
                FROM created
            )
            SELECT * FROM created
        `

        const row = rows[0];

        if (!row) throw new ConflictException('You already applied')

        await this.cache.invalidate(CLUBS_CACHE);

        this.stream.emit(club.hostId, row);

        await this.push.send(club.hostId, 'New request', club.title);

        return row
    }
}
