import { HttpStatus, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { authHeader, closeTestApp, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Refresh tokens (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));

  const refresh = (refreshToken: string) => request(app.getHttpServer()).post('/v1/auth/refresh').send({ refreshToken });
  const logout = (refreshToken: string) => request(app.getHttpServer()).post('/v1/auth/logout').send({ refreshToken });
  const login = (email: string) => request(app.getHttpServer()).post('/v1/auth/login').send({ email, password: 'password123' });

  it('hands out a refresh token on register and on login', async () => {
    const { email, refreshToken } = await registerUser(app);

    expect(refreshToken).toEqual(expect.any(String));
    expect((await login(email).expect(HttpStatus.OK)).body.refreshToken).toEqual(expect.any(String));
  });

  it('makes the access token last 15 minutes unless JWT_ACCESS_TTL says otherwise', async () => {
    const { token } = await registerUser(app);
    const { exp, iat } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());

    expect(exp - iat).toBe(15 * 60);
  });

  it('swaps a refresh token for a new pair, and the new access token works', async () => {
    const { refreshToken, id } = await registerUser(app);

    const res = await refresh(refreshToken).expect(HttpStatus.OK);

    expect(res.body.refreshToken).not.toBe(refreshToken);
    const me = await request(app.getHttpServer()).get('/v1/me').set(authHeader(res.body.token)).expect(HttpStatus.OK);
    expect(me.body.id).toBe(id);
  });

  it('stores a hash, not the token', async () => {
    const { refreshToken } = await registerUser(app);

    const rows = await app.get(PrismaService).$queryRaw<{ tokenHash: string }[]>`SELECT "tokenHash" FROM "RefreshToken"`;

    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(refreshToken);
    expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('accepts a refresh token only once', async () => {
    const { refreshToken } = await registerUser(app);

    await refresh(refreshToken).expect(HttpStatus.OK);
    await refresh(refreshToken).expect(HttpStatus.UNAUTHORIZED);
  });

  it('closes the whole session when an already used token comes back', async () => {
    const { refreshToken } = await registerUser(app);
    const next = (await refresh(refreshToken).expect(HttpStatus.OK)).body.refreshToken;

    await refresh(refreshToken).expect(HttpStatus.UNAUTHORIZED); // someone replays the old token
    await refresh(next).expect(HttpStatus.UNAUTHORIZED); // so the newer one stops working too
  });

  it('lets only one of many simultaneous requests use the same token', async () => {
    const { refreshToken } = await registerUser(app);

    const responses = await Promise.all(Array.from({ length: 10 }, () => refresh(refreshToken)));

    const statuses = responses.map((res) => res.status).sort((a, b) => a - b);
    expect(statuses).toEqual([HttpStatus.OK, ...Array(9).fill(HttpStatus.UNAUTHORIZED)]);
  });

  it('refuses an expired token', async () => {
    const { refreshToken } = await registerUser(app);
    await app.get(PrismaService).$executeRaw`UPDATE "RefreshToken" SET "expiresAt" = (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 minute'`;

    await refresh(refreshToken).expect(HttpStatus.UNAUTHORIZED);
  });

  it('refuses a token that was never issued', async () => {
    await refresh('made-up-token').expect(HttpStatus.UNAUTHORIZED);
  });

  it('refuses a request without a token', async () => {
    await request(app.getHttpServer()).post('/v1/auth/refresh').send({}).expect(HttpStatus.BAD_REQUEST);
  });

  it('refuses a token whose user was deleted', async () => {
    const { refreshToken, id } = await registerUser(app);
    await app.get(PrismaService).$executeRaw`DELETE FROM "User" WHERE id = ${id}`;

    await refresh(refreshToken).expect(HttpStatus.UNAUTHORIZED);
  });

  describe('logout', () => {
    it('makes the refresh token useless', async () => {
      const { refreshToken } = await registerUser(app);

      await logout(refreshToken).expect(HttpStatus.NO_CONTENT);
      await refresh(refreshToken).expect(HttpStatus.UNAUTHORIZED);
    });

    it('ends only that session, not the same user on another device', async () => {
      const first = await registerUser(app);
      const second = (await login(first.email).expect(HttpStatus.OK)).body.refreshToken;

      await logout(first.refreshToken).expect(HttpStatus.NO_CONTENT);

      await refresh(second).expect(HttpStatus.OK);
    });

    it('does not fail for a token that is unknown or already logged out', async () => {
      const { refreshToken } = await registerUser(app);

      await logout('made-up-token').expect(HttpStatus.NO_CONTENT);
      await logout(refreshToken).expect(HttpStatus.NO_CONTENT);
      await logout(refreshToken).expect(HttpStatus.NO_CONTENT);
    });
  });
});
