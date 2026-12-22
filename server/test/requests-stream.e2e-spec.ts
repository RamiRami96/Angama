import { HttpStatus, INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { RequestsStream } from '../src/applications/requests.stream.js';
import type { Application } from '../src/generated/prisma/client.js';
import { CacheService } from '../src/cache/cache.service.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb } from './helpers.js';

describe('Live requests for the host (e2e)', () => {
  let app: INestApplication;
  const connections: AbortController[] = [];

  beforeAll(async () => { app = await createTestApp(); });
  afterAll(() => closeTestApp(app));
  beforeEach(() => resetDb(app));
  afterEach(() => {
    connections.forEach((connection) => connection.abort());
    connections.length = 0;
  });

  async function openStream(token: string) {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const abort = new AbortController();
    connections.push(abort);

    const res = await fetch(`http://127.0.0.1:${port}/v1/requests/stream`, { headers: authHeader(token), signal: abort.signal });
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let received = '';

    async function waitFor(text: string, waitMs = 1500) {
      const timeout = new Promise<void>((resolve) => setTimeout(resolve, waitMs));

      const read = (async () => {
        while (!received.includes(text)) {
          const { value, done } = await reader.read();
          if (done) return;
          received += decoder.decode(value);
        }
      })();

      await Promise.race([read, timeout]);
      return received;
    }

    return { res, waitFor };
  }

  it('is closed without a token', async () => {
    const { port } = app.getHttpServer().address() as AddressInfo;

    const res = await fetch(`http://127.0.0.1:${port}/v1/requests/stream`);

    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
  });

  it('ends open streams and shuts down cleanly when the app closes', async () => {
    const own = await createTestApp();
    const host = await registerUser(own, 'Host');
    const { port } = own.getHttpServer().address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/v1/requests/stream`, { headers: authHeader(host.token) });
    const reader = res.body!.getReader();
    const ended = (async () => { while (!(await reader.read()).done); return true; })().catch(() => true);
    const startedAt = Date.now();

    await closeTestApp(own);

    expect(await ended).toBe(true);
    expect(Date.now() - startedAt).toBeLessThan(2000);
  });

  it('opens an event stream', async () => {
    const host = await registerUser(app, 'Host');

    const { res } = await openStream(host.token);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
  });

  it('pushes a new request to the host of the club', async () => {
    const host = await registerUser(app, 'Host');
    const guest = await registerUser(app, 'Guest Ann');
    const club = await createClub(app, host.token);
    const stream = await openStream(host.token);

    await apply(app, guest.token, club.id, 'Let me in').expect(HttpStatus.CREATED);

    const text = await stream.waitFor('Let me in');
    expect(text).toContain('event: request');
    expect(text).toContain(`"clubId":"${club.id}"`);
    expect(text).toContain(`"userId":"${guest.id}"`);
  });

  it('does not push it to another user', async () => {
    const host = await registerUser(app, 'Host');
    const guest = await registerUser(app, 'Guest Ann');
    const stranger = await registerUser(app, 'Stranger');
    const club = await createClub(app, host.token);
    const strangerStream = await openStream(stranger.token);
    const hostStream = await openStream(host.token);

    await apply(app, guest.token, club.id, 'Let me in').expect(HttpStatus.CREATED);

    expect(await hostStream.waitFor('Let me in')).toContain('Let me in');
    expect(await strangerStream.waitFor('Let me in', 300)).not.toContain('Let me in');
  });

  it('pushes nothing when the application is refused', async () => {
    const host = await registerUser(app, 'Host');
    const guest = await registerUser(app, 'Guest Ann');
    const club = await createClub(app, host.token);
    await apply(app, guest.token, club.id, 'Let me in').expect(HttpStatus.CREATED);
    const stream = await openStream(host.token);

    await apply(app, guest.token, club.id, 'Again').expect(HttpStatus.CONFLICT);

    expect(await stream.waitFor('Again', 300)).not.toContain('Again');
  });

  it('reaches a host connected to another server, once per connection', async () => {
    const cacheA = new CacheService();
    const cacheB = new CacheService();
    const serverA = new RequestsStream(cacheA);
    const serverB = new RequestsStream(cacheB);
    serverA.onModuleInit();
    serverB.onModuleInit();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const onA: unknown[] = [];
    const onB: unknown[] = [];
    serverA.forHost('host').subscribe((event) => onA.push(event));
    serverB.forHost('host').subscribe((event) => onB.push(event));

    serverA.emit('host', { id: 'a1' } as Application);

    await vi.waitFor(() => expect(onB).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(onA).toHaveLength(1);
    expect(onB).toHaveLength(1);

    serverA.onModuleDestroy();
    serverB.onModuleDestroy();
    cacheA.onApplicationShutdown();
    cacheB.onApplicationShutdown();
  });
});
