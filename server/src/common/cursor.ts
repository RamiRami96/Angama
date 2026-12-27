import { BadRequestException } from '@nestjs/common';

export type Cursor = { at: string | null; id: string | null };

export const encodeCursor = (at: Date, id: string) => Buffer.from(JSON.stringify([at.toISOString(), id])).toString('base64url');

export function decodeCursor(cursor: string | undefined): Cursor {
    if (!cursor) return { at: null, id: null };

    try {
        const [at, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as [string, string];

        const valid = /^\d{4}-/.test(at) && new Date(at).toISOString() === at && typeof id === 'string' && /^[\w-]+$/.test(id);

        if (!valid) throw new Error('Wrong time or id');

        return { at, id };
    } catch (error) {
        throw new BadRequestException('Invalid cursor', { cause: error });
    }
}

// The query asks for one row more than the page needs. If that row comes back, there is a next page.
export function cutPage<T extends { id: string }>(rows: T[], pageSize: number, timeOf: (row: T) => Date) {
    const page = rows.slice(0, pageSize);
    const last = page[page.length - 1];

    return { page, nextCursor: rows.length > pageSize ? encodeCursor(timeOf(last), last.id) : null };
}
