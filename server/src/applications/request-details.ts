import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export type RequestDetails = {
    id: string;
    clubId: string;
    appliedAt: Date;
    status: 'pending' | 'approved' | 'declined';
    message: string;
    name: string;
    city: string;
    interests: string[];
    clubTitle: string;
    seatsTotal: number;
    seatsTaken: number;
    hasStarted: boolean;
}

// One request, as its organizer sees it. A plain service, because the worker has no QueryBus.
@Injectable()
export class RequestDetailsService {
    constructor(private readonly prisma: PrismaService) {}

    async find(requestId: string, hostId: string): Promise<RequestDetails | undefined> {
        const rows = await this.prisma.$queryRaw<RequestDetails[]>`
            SELECT a.id, a."clubId", a."appliedAt", CAST(a.status AS text) AS status, a.message, u.name, u.city,
                ARRAY(SELECT i.name FROM "_InterestToUser" iu
                    JOIN "Interest" i ON i.id = iu."A"
                    WHERE iu."B" = u.id ORDER BY i.name) AS interests,
                c.title AS "clubTitle", c."seatsTotal",
                c."startsAt" <= (NOW() AT TIME ZONE 'UTC') AS "hasStarted",
                (SELECT CAST(COUNT(*) AS integer) FROM "Application" x
                    WHERE x."clubId" = c.id AND x.status = 'approved') AS "seatsTaken"
            FROM "Application" a
            JOIN "Club" c ON c.id = a."clubId"
            JOIN "User" u ON u.id = a."userId"
            WHERE a.id = ${requestId} AND c."hostId" = ${hostId}
        `

        return rows[0];
    }
}
