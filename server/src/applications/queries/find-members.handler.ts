import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Member } from '../applications.model.js';
import { FindMembersQuery } from './find-members.query.js';

// No pages: a club has at most SEATS_MAX members.
@QueryHandler(FindMembersQuery)
export class FindMembersHandler implements IQueryHandler<FindMembersQuery> {
    constructor(private readonly prisma: PrismaService) {}

    async execute({ clubId, userId }: FindMembersQuery): Promise<Member[]> {
        const clubs = await this.prisma.$queryRaw<{ hostId: string }[]>`
            SELECT "hostId" FROM "Club" WHERE id = ${clubId}
        `;

        if (!clubs[0]) throw new NotFoundException('Club not found');
        if (clubs[0].hostId !== userId) throw new ForbiddenException('Only the host can see the members');

        return this.prisma.$queryRaw<Member[]>`
            SELECT a.id, u.name, u.city
            FROM "Application" a
            JOIN "User" u ON u.id = a."userId"
            WHERE a."clubId" = ${clubId} AND a.status = 'approved'
            ORDER BY a."appliedAt", a.id
        `;
    }
}
