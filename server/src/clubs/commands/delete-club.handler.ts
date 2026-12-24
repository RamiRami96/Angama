import { NotFoundException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Club } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DeleteClubCommand } from './delete-club.command.js';

@CommandHandler(DeleteClubCommand)
export class DeleteClubHandler implements ICommandHandler<DeleteClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    async execute({ clubId, userId }: DeleteClubCommand): Promise<Club> {
        const rows = await this.prisma.$queryRaw<Club[]>`
            DELETE FROM "Club"
            WHERE "hostId" = ${userId} AND id = ${clubId}
            RETURNING id, "hostId", type, title, description, "startsAt", "durationMin",
                place, language, level, "seatsTotal", "createdAt"
        `

        const club = rows[0];

        if (!club) throw new NotFoundException('Club not found')

        await this.cache.invalidate(CLUBS_CACHE);

        return club;
    }
}
