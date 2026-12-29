import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { CqrsModule } from '@nestjs/cqrs';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ClubsModule } from './clubs/clubs.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReadModule } from './prisma/read.module.js';
import { ConfigModule } from '@nestjs/config';
import { validateApiEnv } from './config/validate-env.js';
import { GracefulShutdown } from './common/graceful-shutdown.js';
import { AuthModule } from './auth/auth.module.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { MeModule } from './me/me.module.js';
import { TelegramModule } from './telegram/telegram.module.js';
import { CacheService } from './cache/cache.service.js';
import { CacheModule } from './cache/cache.module.js';
import { RedisThrottlerStorage } from './common/redis-throttler.storage.js';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { RequestLoggerMiddleware } from './common/request-logger.middleware.js';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateApiEnv }),
    ThrottlerModule.forRootAsync({
      inject: [CacheService],
      useFactory: (cache: CacheService) => ({
        throttlers: [{ ttl: 60_000, limit: 100 }],
        skipIf: () => process.env.THROTTLE_DISABLED === 'true',
        storage: new RedisThrottlerStorage(cache),
      }),
    }),
    CqrsModule.forRoot(),
    CacheModule,
    ReadModule,
    ClubsModule, PrismaModule, AuthModule, ApplicationsModule, MeModule, TelegramModule],
  controllers: [AppController],
  providers: [
    AppService,
    GracefulShutdown,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('{*path}');
  }
}
