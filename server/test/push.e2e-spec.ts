import { HttpStatus, INestApplication } from '@nestjs/common';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { apply, authHeader, closeTestApp, createClub, createTestApp, registerUser, resetDb, review } from './helpers.js';

describe('Push notifications (e2e)', () => {
  let app: INestApplication;
  let expo: Server;
  let sent: { to: string; title: string; body: string }[][];

  beforeAll(async () => {
    expo = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const messages = JSON.parse(Buffer.concat(chunks).toString());
        sent.push(messages);
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ data: messages.map(() => ({ status: 'ok' })) }));
      });
    });
    await new Promise<void>((resolve) => expo.listen(0, '127.0.0.1', resolve));
    vi.stubEnv('EXPO_PUSH_URL', `http://127.0.0.1:${(expo.address() as AddressInfo).port}`);
    app = await createTestApp();
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await closeTestApp(app);
    await new Promise((resolve) => expo.close(resolve));
  });
  beforeEach(async () => {
    sent = [];
    await resetDb(app);
  });

  const saveToken = (token: string, value: string) =>
    request(app.getHttpServer()).post('/v1/me/push-token').set(authHeader(token)).send({ token: value });

  it('sends the host a push when someone applies, and the guest one when the host answers', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token, { title: 'Chess night' });
    await saveToken(host.token, 'ExponentPushToken[host-phone]').expect(HttpStatus.NO_CONTENT);
    await saveToken(guest.token, 'ExponentPushToken[guest-phone]').expect(HttpStatus.NO_CONTENT);

    const application = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual([expect.objectContaining({ to: 'ExponentPushToken[host-phone]', title: 'New request', body: 'Chess night' })]);

    await review(app, host.token, application.id, 'approved').expect(HttpStatus.OK);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual([expect.objectContaining({ to: 'ExponentPushToken[guest-phone]', title: 'You are in', body: 'Chess night' })]);
  });

  it('sends nothing to a user who has no phone registered', async () => {
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token);

    await apply(app, guest.token, club.id).expect(HttpStatus.CREATED);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(sent).toEqual([]);
  });

  it('gives the token to the new user when another account logs in on the same phone', async () => {
    const first = await registerUser(app);
    const second = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, first.token);
    await saveToken(first.token, 'ExponentPushToken[shared]').expect(HttpStatus.NO_CONTENT);
    await saveToken(second.token, 'ExponentPushToken[shared]').expect(HttpStatus.NO_CONTENT);

    await apply(app, guest.token, club.id).expect(HttpStatus.CREATED);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(sent).toEqual([]);
  });

  it('stops sending to a phone after its owner forgets the token, and only the owner can forget it', async () => {
    const host = await registerUser(app);
    const stranger = await registerUser(app);
    const guest = await registerUser(app);
    const secondGuest = await registerUser(app);
    const club = await createClub(app, host.token);
    const token = 'ExponentPushToken[host-phone]';
    await saveToken(host.token, token).expect(HttpStatus.NO_CONTENT);
    const forget = (who: string) =>
      request(app.getHttpServer()).delete(`/v1/me/push-token/${encodeURIComponent(token)}`).set(authHeader(who)).expect(HttpStatus.NO_CONTENT);

    await forget(stranger.token);
    await apply(app, guest.token, club.id).expect(HttpStatus.CREATED);
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    await forget(host.token);
    await apply(app, secondGuest.token, club.id).expect(HttpStatus.CREATED);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(sent).toHaveLength(1);
  });

  it('refuses a token that is not an Expo push token, and needs a login', async () => {
    const user = await registerUser(app);

    await saveToken(user.token, 'not-a-token').expect(HttpStatus.BAD_REQUEST);
    await request(app.getHttpServer()).post('/v1/me/push-token').send({ token: 'ExponentPushToken[a]' }).expect(HttpStatus.UNAUTHORIZED);
  });

  it('saves one push together with the application and with the answer', async () => {
    const prisma = app.get(PrismaService);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
    vi.stubEnv('RABBITMQ_URL', 'amqp://localhost:5999'); // the API only writes to the outbox
    const host = await registerUser(app);
    const guest = await registerUser(app);
    const club = await createClub(app, host.token, { title: 'Chess' });

    const { id } = (await apply(app, guest.token, club.id).expect(HttpStatus.CREATED)).body;
    await apply(app, guest.token, club.id).expect(HttpStatus.CONFLICT);
    await review(app, host.token, id, 'approved').expect(HttpStatus.OK);
    await review(app, host.token, id, 'declined').expect(HttpStatus.CONFLICT);

    const pushes = await prisma.$queryRaw<{ payload: object }[]>`SELECT payload FROM "Outbox" WHERE queue = 'push' ORDER BY "createdAt"`;
    expect(pushes.map((row) => row.payload)).toEqual([
      { userId: host.id, title: 'New request', body: 'Chess' },
      { userId: guest.id, title: 'You are in', body: 'Chess' },
    ]);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
  });
});
