import { NotFoundException } from '@nestjs/common';
import type { QueryBus } from '@nestjs/cqrs';
import { FindClubQuery } from '../clubs/queries/find-club.query.js';

// Buttons can be older than the club, so a deleted club is a normal answer.
export async function findClub(queries: QueryBus, id: string, userId: string) {
    return queries.execute(new FindClubQuery(id, userId)).catch((error: unknown) => {
        if (error instanceof NotFoundException) return undefined;

        throw error;
    });
}
