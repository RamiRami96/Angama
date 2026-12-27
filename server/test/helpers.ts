import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Redis } from 'ioredis';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { CacheService, CLUBS_CACHE } from '../src/cache/cache.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { StorageService } from '../src/storage/storage.service.js';
import { setupApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

export const outbox: { to: string; subject: string; text: string }[] = [];

export const uploads: { key: string; body: Buffer; contentType: string }[] = [];

export const removed: string[] = [];

export const lastMailTo = (email: string) => outbox.findLast((mail) => mail.to === email);

export const tokenIn = (mail?: { text: string }) => mail?.text.match(/token: (\S+)/)?.[1] ?? '';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue({ send: async (to: string, subject: string, text: string) => { outbox.push({ to, subject, text }); } })
    .overrideProvider(StorageService)
    .useValue({ upload: async (key: string, body: Buffer, contentType: string) => { uploads.push({ key, body, contentType }); return `https://files.test/${key}`; }, remove: async (url: string) => { removed.push(url); } })
    .compile();
  const app = moduleRef.createNestApplication({ logger: false });

  setupApp(app);

  await app.listen(0);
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

export const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

let counter = 0;

export async function registerUser(app: INestApplication, name = 'Test User') {
  const email = `user${++counter}@test.dev`;

  const res = await request(app.getHttpServer())
    .post('/v1/auth/register')
    .send({ name, email, password: 'password123', interests: ['English'] })
    .expect(HttpStatus.OK);

  return { token: res.body.token as string, refreshToken: res.body.refreshToken as string, id: res.body.user.id as string, email };
}

export async function createClub(app: INestApplication, token: string, overrides: object = {}) {
  const res = await request(app.getHttpServer())
    .post('/v1/clubs')
    .set(authHeader(token))
    .send({
      title: 'Zebra',
      description: 'Practice English together',
      type: 'speaking',
      startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      durationMin: 60,
      seatsTotal: 5,
      language: 'English',
      place: 'Online',
      interests: ['English'],
      ...overrides,
    })
    .expect(HttpStatus.CREATED);

  return res.body as { id: string };
}

export function apply(app: INestApplication, token: string, clubId: string, message = 'Please let me in') {
  return request(app.getHttpServer())
    .post(`/v1/clubs/${clubId}/applications`)
    .set(authHeader(token))
    .send({ message });
}

export function review(app: INestApplication, token: string, applicationId: string, status: 'approved' | 'declined') {
  return request(app.getHttpServer())
    .patch(`/v1/requests/${applicationId}`)
    .set(authHeader(token))
    .send({ status });
}
