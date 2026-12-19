import { NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Application } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { WithdrawApplicationCommand } from './withdraw-application.command.js';

@CommandHandler(WithdrawApplicationCommand)
export class WithdrawApplicationHandler implements ICommandHandler<WithdrawApplicationCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    async execute({ applicationId, userId }: WithdrawApplicationCommand): Promise<Application> {
        const rows = await this.prisma.$queryRaw<Application[]>`
            DELETE FROM "Application"
            WHERE id = ${applicationId} AND "userId" = ${userId} AND status = 'pending'
            RETURNING *
        `

        const row = rows[0];

        if (!row) throw new NotFoundException('Application not found');

        await this.cache.invalidate(CLUBS_CACHE);

        return row;
    }
}
