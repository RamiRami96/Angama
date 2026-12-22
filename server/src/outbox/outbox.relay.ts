import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { QueueService } from '../queue/queue.service.js';

@Injectable()
export class OutboxRelay {
    private readonly logger = new Logger(OutboxRelay.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly queue: QueueService,
    ) {}

    @Interval(1000)
    async relay() {
        if (!this.queue.enabled) return;

        await this.prisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw<{ id: string; queue: string; payload: object }[]>`
                SELECT id, queue, payload FROM "Outbox"
                WHERE "publishedAt" IS NULL
                ORDER BY "createdAt"
                LIMIT 50
                FOR UPDATE SKIP LOCKED
            `

            for (const row of rows) await this.queue.publish(row.queue, { id: row.id, data: row.payload });

            await tx.$executeRaw`
                UPDATE "Outbox" SET "publishedAt" = (NOW() AT TIME ZONE 'UTC')
                WHERE id = ANY(${rows.map((row) => row.id)})
            `
        }).catch((error: Error) => this.logger.warn(`Outbox relay will try again: ${error.message}`));
    }
}
