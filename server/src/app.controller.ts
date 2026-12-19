import { Controller, Get, VERSION_NEUTRAL, Version } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  // Version-neutral: stays at GET / so uptime checks do not depend on the API version.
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
}
