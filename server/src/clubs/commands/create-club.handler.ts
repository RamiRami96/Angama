import { ConflictException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import type { Club } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateClubCommand } from './create-club.command.js';

@CommandHandler(CreateClubCommand)
export class CreateClubHandler implements ICommandHandler<CreateClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    async execute({ userId, dto }: CreateClubCommand): Promise<string> {
        const clubId = await this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<Club[]>`
                INSERT INTO "Club" 
                    (id, "hostId", type, title, description, "startsAt", "durationMin", place, language, "seatsTotal")
                VALUES
                    (gen_random_uuid(), ${userId}, ${dto.type}, ${dto.title}, ${dto.description}, ${new Date(dto.startsAt)}, ${dto.durationMin}, ${dto.place}, ${dto.language}, ${dto.seatsTotal})
                ON CONFLICT ("hostId") DO NOTHING
                RETURNING *
            `

            const row = rows[0];

            if (!row) throw new ConflictException('You already host a club')

            if (dto.interests.length) {
                await tx.$executeRaw`
                    INSERT INTO "_ClubToInterest" ("A", "B")
                    SELECT ${row.id}, id FROM "Interest"
                    WHERE name = ANY(${dto.interests})
                `
            }

            return row.id
        })

        await this.cache.invalidate(CLUBS_CACHE);

        return clubId;
    }
}
