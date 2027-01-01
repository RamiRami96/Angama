import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import * as Sentry from '@sentry/node';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CleanupService {
    constructor(private readonly prisma: PrismaService) {}

    @Cron('0 3 * * *')
    async run() {
        try {
            await this.remove(this.prisma.$executeRaw`DELETE FROM "Outbox" WHERE "publishedAt" < (NOW() AT TIME ZONE 'UTC') - INTERVAL '7 days'`);
            await this.remove(this.prisma.$executeRaw`DELETE FROM "ProcessedMessage" WHERE "processedAt" < (NOW() AT TIME ZONE 'UTC') - INTERVAL '7 days'`);
        } catch (error) {
            Sentry.captureException(error, { tags: { job: 'cleanup' } });
            throw error; // the scheduler writes it to the log
        }
    }

    private async remove(rows: Prisma.PrismaPromise<number>) {
        await this.prisma.$transaction([this.prisma.$executeRaw`SET LOCAL statement_timeout = '5min'`, rows]);
    }
}
