import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();

  // Keep in sync with src/main.ts
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));

  // Listen once: supertest would otherwise start a server per request, which spreads
  // "simultaneous" requests out and hides race conditions.
  await app.listen(0);
  return app;
}

export async function closeTestApp(app: INestApplication) {
  await app.get(PrismaService).$disconnect();
  await app.close();
}

// Empties the tables the tests write to. "Interest" is left alone.
export async function resetDb(app: INestApplication) {
  await app.get(PrismaService).$executeRaw`TRUNCATE "Application", "Club", "User" CASCADE`;
}

export const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

let counter = 0;

export async function registerUser(app: INestApplication, name = 'Test User') {
  const email = `user${++counter}@test.dev`;

  const res = await request(app.getHttpServer())
    .post('/auth/register')
    .send({ name, email, password: 'password123', interests: ['English'] })
    .expect(200);

  return { token: res.body.token as string, id: res.body.user.id as string, email };
}

export async function createClub(app: INestApplication, token: string, overrides: object = {}) {
  const res = await request(app.getHttpServer())
    .post('/clubs')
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
    .expect(201);

  return res.body as { id: string };
}

export function apply(app: INestApplication, token: string, clubId: string) {
  return request(app.getHttpServer())
    .post(`/clubs/${clubId}/applications`)
    .set(authHeader(token))
    .send({ message: 'Please let me in' });
}

export function review(app: INestApplication, token: string, applicationId: string, status: 'approved' | 'declined') {
  return request(app.getHttpServer())
    .patch(`/requests/${applicationId}`)
    .set(authHeader(token))
    .send({ status });
}
