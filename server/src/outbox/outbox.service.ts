import { Injectable } from '@nestjs/common';
import type { PrismaClient } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type Db = Pick<PrismaClient, '$executeRaw'>;

@Injectable()
export class OutboxService {
    constructor(private readonly prisma: PrismaService) {}

    add(queue: string, data: object, db: Db = this.prisma) {
        return db.$executeRaw`
            INSERT INTO "Outbox" (id, queue, payload)
            VALUES (gen_random_uuid(), ${queue}, ${JSON.stringify(data)}::jsonb)
        `
    }

    async once(id: string, work: () => Promise<void>) {
        const done = await this.prisma.$queryRaw<unknown[]>`SELECT 1 FROM "ProcessedMessage" WHERE id = ${id}`;

        if (done.length) return;

        await work();

        await this.prisma.$executeRaw`INSERT INTO "ProcessedMessage" (id) VALUES (${id}) ON CONFLICT DO NOTHING`;
    }
}
