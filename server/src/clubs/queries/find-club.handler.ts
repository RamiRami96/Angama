import { NotFoundException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ClubDetails, ClubRow } from '../clubs.model.js';
import { FindClubQuery } from './find-club.query.js';

@QueryHandler(FindClubQuery)
export class FindClubHandler implements IQueryHandler<FindClubQuery> {
    constructor(private readonly prisma: PrismaService) {}

    async execute({ id, userId }: FindClubQuery): Promise<ClubDetails> {
        const rows = await this.prisma.$queryRaw<(ClubRow & Pick<ClubDetails, 'interests'>)[]>`
            SELECT c.id, c.type, c.title, c.description, c."startsAt", c."durationMin",
                c.place, c.language, c."seatsTotal",
                CAST(COUNT(a."clubId") AS integer) AS "seatsTaken",
                ARRAY(SELECT i.name FROM "_ClubToInterest" ci
                    JOIN "Interest" i ON i.id = ci."B"
                    WHERE ci."A" = c.id ORDER BY i.id) AS interests,
            u.id AS "organizerId",
            u.name AS "organizerName",
            CASE WHEN c."hostId" = ${userId} then 'host' 
                ELSE COALESCE(
                    (SELECT CAST(m.status AS text) FROM "Application" m
                    WHERE m."clubId" = c.id AND m."userId" = ${userId}),
                    'none')
            END AS "myStatus"
            FROM "Club" c
            JOIN "User" u ON u.id = c."hostId"
            LEFT JOIN "Application" a ON a."clubId" = c.id AND a.status = 'approved'
            WHERE c.id = ${id}
            GROUP BY c.id, u.id
        `
        const club = rows[0]

        if(!club) throw new NotFoundException('Club not found')
        
        const { organizerId, organizerName, ...rest } = club

        return { ...rest, organizer: { id: organizerId, name: organizerName } }
    }
}
