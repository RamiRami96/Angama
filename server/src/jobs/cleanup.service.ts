import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CleanupService {
    constructor(private readonly prisma: PrismaService) {}

    @Cron('0 3 * * *')
    async run() {
        await this.prisma.$executeRaw`DELETE FROM "RefreshToken" WHERE "expiresAt" < (NOW() AT TIME ZONE 'UTC')`;
        await this.prisma.$executeRaw`DELETE FROM "EmailToken" WHERE "expiresAt" < (NOW() AT TIME ZONE 'UTC')`;
        await this.prisma.$executeRaw`DELETE FROM "Outbox" WHERE "publishedAt" < (NOW() AT TIME ZONE 'UTC') - INTERVAL '7 days'`;
        await this.prisma.$executeRaw`DELETE FROM "ProcessedMessage" WHERE "processedAt" < (NOW() AT TIME ZONE 'UTC') - INTERVAL '7 days'`;
        await this.prisma.$executeRaw`DELETE FROM "Notification" WHERE "createdAt" < (NOW() AT TIME ZONE 'UTC') - INTERVAL '90 days'`;
    }
}
