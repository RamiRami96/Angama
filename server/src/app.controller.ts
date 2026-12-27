import { Controller, Get, Res, ServiceUnavailableException, VERSION_NEUTRAL, Version } from '@nestjs/common';
import type { Response } from 'express';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AppService } from './app.service.js';
import { GracefulShutdown } from './common/graceful-shutdown.js';
import { dbConnections, dbPool, deadRows, oldestTransaction, outboxOldest, register } from './metrics/metrics.js';
import { PrismaService } from './prisma/prisma.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
    private readonly shutdown: GracefulShutdown,
  ) {}

  @Get()
  @Version(VERSION_NEUTRAL)
  @ApiExcludeEndpoint()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('live')
  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @ApiExcludeEndpoint()
  live() {
    return { status: 'ok' };
  }

  @Get(['ready', 'health'])
  @Version(VERSION_NEUTRAL)
  @SkipThrottle()
  @ApiExcludeEndpoint()
  async ready() {
    if (this.shutdown.shuttingDown) throw new ServiceUnavailableException('The server is shutting down');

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

    const transactions = await this.prisma.$queryRaw<{ age: number }[]>`
      SELECT COALESCE(MAX(EXTRACT(EPOCH FROM NOW() - xact_start)), 0)::float AS age
      FROM pg_stat_activity
      WHERE datname = current_database() AND backend_type = 'client backend' AND pid <> pg_backend_pid()
    `.catch(() => []);

    oldestTransaction.set(transactions[0]?.age ?? 0);

    const tables = await this.prisma.$queryRaw<{ name: string; dead: number }[]>`
      SELECT relname AS name, n_dead_tup::float AS dead FROM pg_stat_user_tables
    `.catch(() => []);

    for (const { name, dead } of tables) deadRows.set({ table: name }, dead);

    const connections = await this.prisma.$queryRaw<{ used: number; max: number }[]>`
      SELECT COUNT(*)::int AS used, current_setting('max_connections')::int AS max
      FROM pg_stat_activity WHERE backend_type = 'client backend'
    `.catch(() => []);

    for (const { used, max } of connections) {
      dbConnections.set({ state: 'used' }, used);
      dbConnections.set({ state: 'max' }, max);
    }

    res.type(register.contentType);

    return register.metrics();
  }
}
