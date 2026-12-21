import { Controller, Get, Res, VERSION_NEUTRAL, Version } from '@nestjs/common';
import type { Response } from 'express';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AppService } from './app.service.js';
import { register } from './metrics/metrics.js';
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
  metrics(@Res({ passthrough: true }) res: Response) {
    res.type(register.contentType);

    return register.metrics();
  }
}
