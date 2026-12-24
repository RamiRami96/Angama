import { setTimeout as sleep } from 'node:timers/promises';

type PrismaError = { code?: string; meta?: { driverAdapterError?: { cause?: { kind?: string } } } } | null;

export function isConflict(error: unknown) {
    const { code, meta } = (error as PrismaError) ?? {};

    return code === 'P2034' || meta?.driverAdapterError?.cause?.kind === 'TransactionWriteConflict';
}

export async function retryOnConflict<T>(work: () => Promise<T>, attempts = 3): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        try {
            return await work();
        } catch (error) {
            if (attempt >= attempts || !isConflict(error)) throw error;

            await sleep(Math.random() * 50 * attempt);
        }
    }
}
