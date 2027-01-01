import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { CqrsModule } from '@nestjs/cqrs';
import { AppController } from './app.controller.js';
import { ClubsModule } from './clubs/clubs.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReadModule } from './prisma/read.module.js';
import { ConfigModule } from '@nestjs/config';
import { validateApiEnv } from './config/validate-env.js';
import { GracefulShutdown } from './common/graceful-shutdown.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { MeModule } from './me/me.module.js';
import { TelegramModule } from './telegram/telegram.module.js';
import { CacheModule } from './cache/cache.module.js';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { RequestLoggerMiddleware } from './common/request-logger.middleware.js';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateApiEnv }),
    CqrsModule.forRoot(),
    CacheModule,
    ReadModule,
    ClubsModule, PrismaModule, ApplicationsModule, MeModule, TelegramModule],
  controllers: [AppController],
  providers: [
    GracefulShutdown,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('{*path}');
  }
}
