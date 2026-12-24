import { Controller, Get, Res, VERSION_NEUTRAL, Version } from '@nestjs/common';
import type { Response } from 'express';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AppService } from './app.service.js';
import { dbPool, outboxOldest, register } from './metrics/metrics.js';
import { PrismaService } from './prisma/prisma.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @Version(VERSION_NEUTRAL)
  @ApiExcludeEndpoint()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;

    return { status: 'ok' };
  }

  @Get('metrics')
  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async metrics(@Res({ passthrough: true }) res: Response) {
    const { totalCount, idleCount, waitingCount } = this.prisma.pool;
    dbPool.set({ state: 'total' }, totalCount);
    dbPool.set({ state: 'idle' }, idleCount);
    dbPool.set({ state: 'waiting' }, waitingCount);

    const rows = await this.prisma.$queryRaw<{ age: number }[]>`
      SELECT COALESCE(EXTRACT(EPOCH FROM NOW() - MIN("createdAt")), 0)::float AS age
      FROM "Outbox" WHERE "publishedAt" IS NULL
    `.catch(() => []);

    outboxOldest.set(rows[0]?.age ?? 0);
    res.type(register.contentType);

    return register.metrics();
  }
}
