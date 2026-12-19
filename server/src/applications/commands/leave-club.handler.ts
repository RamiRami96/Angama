import { NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Application } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { LeaveClubCommand } from './leave-club.command.js';

@CommandHandler(LeaveClubCommand)
export class LeaveClubHandler implements ICommandHandler<LeaveClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    async execute({ clubId, userId }: LeaveClubCommand): Promise<Application> {
        const rows = await this.prisma.$queryRaw<Application[]>`
            DELETE FROM "Application"
            WHERE "clubId" = ${clubId} AND "userId" = ${userId} AND status = 'approved'
            RETURNING *
        `

        const row = rows[0];

        if (!row) throw new NotFoundException('You are not a member of this club');

        await this.cache.invalidate(CLUBS_CACHE);

        return row;
    }
}
