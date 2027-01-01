import { NotFoundException } from '@nestjs/common';
import type { QueryBus } from '@nestjs/cqrs';
import { FindClubQuery } from '../clubs/queries/find-club.query.js';

export async function findClub(queries: QueryBus, id: string, userId: string) {
    return queries.execute(new FindClubQuery(id, userId)).catch((error: unknown) => {
        if (error instanceof NotFoundException) return undefined;

        throw error;
    });
}
