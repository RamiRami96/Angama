import { Controller, Get, VERSION_NEUTRAL, Version } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // Version-neutral: stays at GET / so uptime checks do not depend on the API version.
  @Get()
  @Version(VERSION_NEUTRAL)
  @ApiExcludeEndpoint()
  getHello(): string {
    return this.appService.getHello();
  }
}
