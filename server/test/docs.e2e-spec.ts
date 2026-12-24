import { HttpStatus, INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import { authHeader, closeTestApp, createTestApp, registerUser, resetDb } from './helpers.js';

type Operation = { summary?: string; tags?: string[]; security?: unknown[]; responses: Record<string, unknown>; requestBody?: unknown };

describe('API documentation (e2e)', () => {
  let app: INestApplication;
  let doc: OpenAPIObject;

  beforeAll(async () => {
    app = await createTestApp();
    doc = (await request(app.getHttpServer()).get('/docs/json').expect(HttpStatus.OK)).body;
  });
  afterAll(() => closeTestApp(app));

  const operations = () =>
    Object.entries(doc.paths).flatMap(([path, methods]) =>
      Object.entries(methods as Record<string, Operation>).map(([method, operation]) => ({ path, method, operation })),
    );

  it('serves the interactive page', async () => {
    const res = await request(app.getHttpServer()).get('/docs').expect(HttpStatus.OK);

    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('Swagger UI');
  });

  it('describes the API under /v1 only', () => {
    const paths = Object.keys(doc.paths);

    expect(paths).toEqual(expect.arrayContaining([
      '/v1/auth/login', '/v1/auth/refresh', '/v1/clubs', '/v1/clubs/{id}', '/v1/clubs/{id}/applications',
      '/v1/requests/{id}', '/v1/me', '/v1/me/avatar',
    ]));
    expect(paths.every((path) => path.startsWith('/v1/'))).toBe(true);
  });

  it('gives every operation a summary and a tag, so new routes cannot go undocumented', () => {
    for (const { path, method, operation } of operations()) {
      expect(operation.summary, `${method.toUpperCase()} ${path} has no summary`).toBeTruthy();
      expect(operation.tags?.length, `${method.toUpperCase()} ${path} has no tag`).toBeGreaterThan(0);
    }
  });

  it('marks every route except the open auth routes as needing a token', () => {
    const open = [
      '/v1/auth/register', '/v1/auth/login', '/v1/auth/refresh', '/v1/auth/logout',
      '/v1/auth/verify-email', '/v1/auth/forgot-password', '/v1/auth/reset-password',
    ];

    for (const { path, method, operation } of operations()) {
      const needsToken = (operation.security ?? []).length > 0;
      expect(needsToken, `${method.toUpperCase()} ${path}`).toBe(!open.includes(path));
    }
    expect(doc.components?.securitySchemes).toHaveProperty('bearer');
  });

  it('documents the limits of the request fields', () => {
    const schemas = doc.components!.schemas as Record<string, { properties: Record<string, Record<string, unknown>>; required?: string[] }>;

    expect(schemas.RegisterDto.properties.password).toMatchObject({ minLength: 8, maxLength: 72 });
    expect(schemas.RegisterDto.required).toEqual(expect.arrayContaining(['name', 'email', 'password', 'interests']));
    expect(schemas.ReviewDto.properties.status.enum).toEqual(['approved', 'declined']);
  });

  it('documents the error answers with the shared error shape', () => {
    const login = (doc.paths['/v1/auth/login'] as { post: Operation }).post;

    expect(Object.keys(login.responses)).toEqual(expect.arrayContaining(['200', '400', '401', '429']));
    expect(doc.components!.schemas).toHaveProperty('ErrorResponse');
  });

  it('documents the filters of the club list as query parameters', () => {
    const list = (doc.paths['/v1/clubs'] as { get: { parameters: { name: string; in: string }[] } }).get;

    expect(list.parameters.map((p) => p.name)).toEqual(expect.arrayContaining(['search', 'online', 'week', 'freeSeats', 'language', 'date', 'type', 'cursor']));
  });

  it('keeps the strict content policy on the API but relaxes it on the docs page', async () => {
    await resetDb(app);
    const { token } = await registerUser(app);
    await resetDb(app);

    const api = await request(app.getHttpServer()).get('/v1/me').set(authHeader(token));
    const docs = await request(app.getHttpServer()).get('/docs').expect(HttpStatus.OK);

    expect(api.headers['content-security-policy']).toBeDefined();
    expect(docs.headers['content-security-policy']).toBeUndefined();
    expect(docs.headers['x-content-type-options']).toBe('nosniff');
  });
});
