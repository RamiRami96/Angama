type PrismaError = { code?: string; message?: string; meta?: { driverAdapterError?: { cause?: { originalCode?: string } } } } | null;

const CODES = [
    '57014',
    '55P03',
    '53300',
    'P2028',
];

export function isUnavailable(error: unknown): boolean {
    const { code, message, meta } = (error as PrismaError) ?? {};

    return CODES.includes(meta?.driverAdapterError?.cause?.originalCode ?? code ?? '')
        || !!message?.includes('timeout exceeded when trying to connect')
        || !!message?.includes('query_wait_timeout');
}
