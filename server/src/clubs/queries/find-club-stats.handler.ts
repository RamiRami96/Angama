import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ClubStats, ClubTotals, ClubWeek } from '../clubs.model.js';
import { FindClubStatsQuery } from './find-club-stats.query.js';

@QueryHandler(FindClubStatsQuery)
export class FindClubStatsHandler implements IQueryHandler<FindClubStatsQuery> {
    constructor(private readonly prisma: PrismaService) {}

    async execute({ id, userId }: FindClubStatsQuery): Promise<ClubStats> {
        const weeksShown = 8;

        return this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<(ClubTotals & { hostId: string })[]>`
                SELECT c."hostId",
                    COUNT(a."clubId")::int AS total,
                    (COUNT(*) FILTER (WHERE a.status = 'pending'))::int AS pending,
                    (COUNT(*) FILTER (WHERE a.status = 'approved'))::int AS approved,
                    (COUNT(*) FILTER (WHERE a.status = 'declined'))::int AS declined,
                    ROUND(100.0 * COUNT(*) FILTER (WHERE a.status = 'approved')
                        / NULLIF(COUNT(*) FILTER (WHERE a.status IN ('approved', 'declined')), 0))::int AS "approvalRate"
                FROM "Club" c
                LEFT JOIN "Application" a ON a."clubId" = c.id
                WHERE c.id = ${id}
                GROUP BY c.id
            `

            const row = rows[0];

            if (!row) throw new NotFoundException('Club not found');

            const { hostId, ...totals } = row;

            if (hostId !== userId) throw new ForbiddenException('Only the host can see the statistics');

            const weeks = await tx.$queryRaw<ClubWeek[]>`
                WITH weekly AS (
                    SELECT date_trunc('week', "appliedAt" AT TIME ZONE 'UTC') AS week, COUNT(*)::int AS applications
                    FROM "Application"
                    WHERE "clubId" = ${id}
                    GROUP BY 1
                ),
                calendar AS (
                    SELECT generate_series(
                        date_trunc('week', "createdAt"),
                        date_trunc('week', NOW() AT TIME ZONE 'UTC'),
                        INTERVAL '1 week'
                    ) AS week
                    FROM "Club"
                    WHERE id = ${id}
                ),
                latest AS (
                    SELECT week,
                        COALESCE(applications, 0) AS applications,
                        COALESCE(applications, 0) - LAG(COALESCE(applications, 0), 1, 0) OVER (ORDER BY week) AS change,
                        (SUM(COALESCE(applications, 0)) OVER (ORDER BY week))::int AS "runningTotal"
                    FROM calendar
                    LEFT JOIN weekly USING (week)
                    ORDER BY week DESC
                    LIMIT ${weeksShown}
                )
                SELECT to_char(week, 'YYYY-MM-DD') AS week, applications, change, "runningTotal"
                FROM latest
                ORDER BY latest.week
            `

            return { ...totals, weeks };
        }, { isolationLevel: 'RepeatableRead' });
    }
}
