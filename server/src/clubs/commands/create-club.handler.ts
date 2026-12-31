import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CacheService, CLUBS_CACHE } from '../../cache/cache.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AlreadyHostingException, ClubInPastException } from '../clubs.errors.js';
import { CreateClubCommand } from './create-club.command.js';

@CommandHandler(CreateClubCommand)
export class CreateClubHandler implements ICommandHandler<CreateClubCommand> {
    constructor(
        private readonly prisma: PrismaService,
        private readonly cache: CacheService,
    ) {}

    async execute({ userId, dto }: CreateClubCommand): Promise<string> {
        if (new Date(dto.startsAt) <= new Date()) throw new ClubInPastException();

        const clubId = await this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<{ id: string }[]>`
                INSERT INTO "Club" 
                    (id, "hostId", type, title, description, "startsAt", "durationMin", place, language, "seatsTotal")
                VALUES
                    (gen_random_uuid(), ${userId}, ${dto.type}, ${dto.title}, ${dto.description}, ${new Date(dto.startsAt)}, ${dto.durationMin}, ${dto.place}, ${dto.language}, ${dto.seatsTotal})
                ON CONFLICT ("hostId") DO NOTHING
                RETURNING id
            `

            const row = rows[0];

            if (!row) throw new AlreadyHostingException()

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
