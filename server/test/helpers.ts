import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import { AppModule } from '../src/app.module.js';
import { CacheService, CLUBS_CACHE } from '../src/cache/cache.service.js';
import { setupApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });

  setupApp(app);

  await app.listen(0, '127.0.0.1'); // without the address, macOS can share the port with another program, which then answers
  return app;
}

export async function closeTestApp(app: INestApplication) {
  await app.get(PrismaService).$disconnect();
  await app.close();
}

export async function resetDb(app: INestApplication) {
  await app.get(PrismaService).$executeRaw`TRUNCATE "Application", "Club", "User" CASCADE`;
  await app.get(CacheService).invalidate(CLUBS_CACHE); // all users share the cached list, so it would outlive the test
}

// Rate limits live in Redis, so they outlive the app that counted them.
export async function resetRateLimits() {
  const redis = new Redis(process.env.REDIS_URL as string);
  const keys = await redis.keys('throttle:*');

  if (keys.length) await redis.del(keys);
  redis.disconnect();
}
