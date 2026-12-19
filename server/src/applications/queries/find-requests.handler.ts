import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { RequestRow, RequestsPage } from '../applications.model.js';
import { FindRequestsQuery } from './find-requests.query.js';

@QueryHandler(FindRequestsQuery)
export class FindRequestsHandler implements IQueryHandler<FindRequestsQuery> {
    constructor(private readonly prisma: PrismaService) {}

    async execute({ clubId, userId, page }: FindRequestsQuery): Promise<RequestsPage> {
        const pageSize = 5;
        const pageNum = Math.max(Number(page) || 1, 1);
        const offset = (pageNum - 1) * pageSize;

        const clubs = await this.prisma.$queryRaw<{ hostId: string }[]>`
            SELECT "hostId" FROM "Club" WHERE id = ${clubId}
        `

        const club = clubs[0];

        if (!club) throw new NotFoundException('Club not found');
        
        if (club.hostId !== userId) throw new ForbiddenException('Only the host can see requests');


        const rows = await this.prisma.$queryRaw<RequestRow[]>`
            SELECT a.id, a."clubId", a.message, u.id AS "userId", u.name AS "userName",
                ARRAY(
                    SELECT i.name FROM "Interest" i
                    JOIN "_InterestToUser" iu ON iu."A" = i.id
                    WHERE iu."B" = u.id
                ) AS interests
            FROM "Application" a
            JOIN "User" u ON u.id = a."userId"
            WHERE a."clubId" = ${clubId} AND a.status = 'pending'
            ORDER BY a."createdAt"
            LIMIT ${pageSize} OFFSET ${offset}
        `

        const counts = await this.prisma.$queryRaw<{ total: bigint }[]>`
            SELECT COUNT(*) AS total FROM "Application"
            WHERE "clubId" = ${clubId} AND status = 'pending'
        `

        const count = counts[0]

        const total = Number(count.total)

        const items = rows.map(({ userId: requesterId, userName, interests, ...request }) => ({
            ...request,
            user: { id: requesterId, name: userName, interests },
        }))

        return { items, nextPage: offset + pageSize < total ? pageNum + 1 : null, total }
    }
}
