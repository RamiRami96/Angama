import { Injectable } from '@nestjs/common';
import { context, propagation, ROOT_CONTEXT, trace } from '@opentelemetry/api';
import type { PrismaClient } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type Db = Pick<PrismaClient, '$executeRaw'>;

@Injectable()
export class OutboxService {
    constructor(private readonly prisma: PrismaService) {}

    add(queue: string, data: object, db: Db = this.prisma) {
        const carrier: Record<string, string> = {};

        propagation.inject(context.active(), carrier);

        return db.$executeRaw`
            INSERT INTO "Outbox" (id, queue, payload, traceparent)
            VALUES (gen_random_uuid(), ${queue}, ${JSON.stringify(data)}::jsonb, ${carrier.traceparent ?? null})
        `
    }

    handle(name: string, message: { id: string; traceparent?: string | null }, work: () => Promise<void>) {
        const parent = propagation.extract(ROOT_CONTEXT, { traceparent: message.traceparent ?? '' });

        return trace.getTracer('angama').startActiveSpan(name, {}, parent, async (span) => {
            try {
                await this.once(message.id, work);
            } finally {
                span.end();
            }
        });
    }

    async once(id: string, work: () => Promise<void>) {
        const done = await this.prisma.$queryRaw<unknown[]>`SELECT 1 FROM "ProcessedMessage" WHERE id = ${id}`;

        if (done.length) return;

        await work();

        await this.prisma.$executeRaw`INSERT INTO "ProcessedMessage" (id) VALUES (${id}) ON CONFLICT DO NOTHING`;
    }
}
