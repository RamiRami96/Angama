import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Metrics (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const metrics = async () => (await request(app.getHttpServer()).get('/metrics').expect(HttpStatus.OK)).text;

  it('serves Prometheus text with the Node default metrics, open and outside /v1', async () => {
    const res = await request(app.getHttpServer()).get('/metrics').expect(HttpStatus.OK);

    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('nodejs_eventloop_lag_seconds');
  });

  it('shows 0 for an empty outbox and the age of an unpublished row', async () => {
    const prisma = app.get(PrismaService);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
    expect(await metrics()).toMatch(/outbox_oldest_unpublished_seconds 0\n/);

    await prisma.$executeRaw`
      INSERT INTO "Outbox" (id, queue, payload, "createdAt")
      VALUES (gen_random_uuid(), 'mail', '{}'::jsonb, NOW() - INTERVAL '10 minutes')
    `;
    const age = Number((await metrics()).match(/^outbox_oldest_unpublished_seconds (\S+)/m)?.[1]);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;

    expect(age).toBeGreaterThan(590);
    expect(age).toBeLessThan(700);

    await prisma.$executeRaw`INSERT INTO "Outbox" (id, queue, payload) VALUES (gen_random_uuid(), 'mail', '{}'::jsonb)`;
    const fresh = Number((await metrics()).match(/^outbox_oldest_unpublished_seconds (\S+)/m)?.[1]);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;

    expect(fresh).toBeGreaterThanOrEqual(0);
    expect(fresh).toBeLessThan(5);
  });

  it('shows a transaction that stays open, and the tables', async () => {
    const text = await app.get(PrismaService).$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1`;
      await new Promise((resolve) => setTimeout(resolve, 1100));
      return metrics();
    });

    expect(Number(text.match(/^db_oldest_transaction_seconds (\S+)/m)?.[1])).toBeGreaterThan(1);
    expect(text).toMatch(/^db_dead_rows\{table="Outbox"\} \d+/m);
    expect(text).toMatch(/^db_connections\{state="used"\} [1-9]/m);
    expect(text).toMatch(/^db_connections\{state="max"\} [1-9]/m);
  });

  it('counts requests by the route pattern, never by the real id', async () => {
    const host = await registerUser(app);
    const club = await createClub(app, host.token);

    await request(app.getHttpServer()).get(`/v1/clubs/${club.id}`).set(authHeader(host.token)).expect(HttpStatus.OK);

    const text = await metrics();
    expect(text).toMatch(/http_request_duration_seconds_count\{[^}]*method="GET"[^}]*route="\/v1\/clubs\/:id"[^}]*status="200"[^}]*\} [1-9]/);
    expect(text).not.toContain(club.id);
  });

  it('puts unknown paths under one "unmatched" route, so bots cannot create endless series', async () => {
    await request(app.getHttpServer()).get('/v1/not-a-route-1').expect(HttpStatus.NOT_FOUND);
    await request(app.getHttpServer()).get('/v1/not-a-route-2').expect(HttpStatus.NOT_FOUND);

    const text = await metrics();
    expect(text).toMatch(/route="unmatched"[^}]*status="404"[^}]*\} [2-9]/);
    expect(text).not.toContain('not-a-route');
  });

  it('counts cache hits and misses of the club list', async () => {
    const host = await registerUser(app);
    await createClub(app, host.token);
    const count = async (result: string) =>
      Number((await metrics()).match(new RegExp(`cache_lookups_total\\{result="${result}"\\} (\\d+)`))?.[1] ?? 0);
    const [hits, misses] = [await count('hit'), await count('miss')];

    await request(app.getHttpServer()).get('/v1/clubs').set(authHeader(host.token)).expect(HttpStatus.OK);
    await request(app.getHttpServer()).get('/v1/clubs').set(authHeader(host.token)).expect(HttpStatus.OK);

    expect(await count('miss')).toBe(misses + 1);
    expect(await count('hit')).toBe(hits + 1);
  });
});
