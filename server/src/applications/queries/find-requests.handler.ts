import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { cutPage, decodeCursor } from '../../common/cursor.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { RequestRow, RequestsPage } from '../applications.model.js';
import { FindRequestsQuery } from './find-requests.query.js';

@QueryHandler(FindRequestsQuery)
export class FindRequestsHandler implements IQueryHandler<FindRequestsQuery> {
    constructor(private readonly prisma: PrismaService) {}

    async execute({ clubId, userId, cursor }: FindRequestsQuery): Promise<RequestsPage> {
        const pageSize = 5;
        const after = decodeCursor(cursor);

        const clubs = await this.prisma.$queryRaw<{ hostId: string }[]>`
            SELECT "hostId" FROM "Club" WHERE id = ${clubId}
        `

        const club = clubs[0];

        if (!club) throw new NotFoundException('Club not found');
        
        if (club.hostId !== userId) throw new ForbiddenException('Only the host can see requests');


        const rows = await this.prisma.$queryRaw<RequestRow[]>`
            SELECT a.id, a."clubId", a.message, a."appliedAt", u.id AS "userId", u.name AS "userName",
                ARRAY(
                    SELECT i.name FROM "Interest" i
                    JOIN "_InterestToUser" iu ON iu."A" = i.id
                    WHERE iu."B" = u.id
                ) AS interests
            FROM "Application" a
            JOIN "User" u ON u.id = a."userId"
            WHERE a."clubId" = ${clubId} AND a.status = 'pending'
                AND (${after.at}::timestamptz IS NULL
                    OR (a."appliedAt", a.id) > (${after.at}::timestamptz, ${after.id}))
            ORDER BY a."appliedAt", a.id
            LIMIT ${pageSize + 1}
        `

        const counts = await this.prisma.$queryRaw<{ total: bigint }[]>`
            SELECT COUNT(*) AS total FROM "Application"
            WHERE "clubId" = ${clubId} AND status = 'pending'
        `

        const count = counts[0]

        const total = Number(count.total)

        const { page, nextCursor } = cutPage(rows, pageSize, (row) => row.appliedAt);

        const items = page.map(({ userId: requesterId, userName, interests, appliedAt: _appliedAt, ...request }) => ({
            ...request,
            user: { id: requesterId, name: userName, interests },
        }))

        return { items, nextCursor, total }
    }
}
