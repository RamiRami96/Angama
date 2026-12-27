type PrismaError = { code?: string; message?: string; meta?: { driverAdapterError?: { cause?: { originalCode?: string } } } } | null;

const CODES = [
    '57014', // statement_timeout
    '55P03', // lock_timeout
    '53300', // PostgreSQL has no free connections
    'P2028', // Prisma could not start the transaction in time, or it took too long
];

export function isUnavailable(error: unknown): boolean {
    const { code, message, meta } = (error as PrismaError) ?? {};

    return CODES.includes(meta?.driverAdapterError?.cause?.originalCode ?? code ?? '')
        || !!message?.includes('timeout exceeded when trying to connect') // the pool has no code for this
        || !!message?.includes('query_wait_timeout'); // PgBouncer's pool is full
}
