import { INestApplication } from '@nestjs/common';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AlreadyAppliedException, AlreadyReviewedException } from '../src/applications/applications.errors.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PushService } from '../src/push/push.service.js';
import { addClub, addUser, answer, applyTo } from './actions.js';
import { closeTestApp, createTestApp, resetDb } from './helpers.js';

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

  const saveToken = (userId: string, token: string) => app.get(PushService, { strict: false }).register(userId, token);

  it('sends the host a push when someone applies, and the guest one when the host answers', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, host, { title: 'Chess night' });
    await saveToken(host, 'ExponentPushToken[host-phone]');
    await saveToken(guest, 'ExponentPushToken[guest-phone]');

    const application = await applyTo(app, guest, club);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual([expect.objectContaining({ to: 'ExponentPushToken[host-phone]', title: 'New request', body: 'Chess night' })]);

    await answer(app, host, application.id, 'approved');
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual([expect.objectContaining({ to: 'ExponentPushToken[guest-phone]', title: 'You are in', body: 'Chess night' })]);
  });

  it('sends nothing to a user who has no phone registered', async () => {
    const host = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, host);

    await applyTo(app, guest, club);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(sent).toEqual([]);
  });

  it('gives the token to the new user when another account logs in on the same phone', async () => {
    const first = await addUser(app);
    const second = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, first);
    await saveToken(first, 'ExponentPushToken[shared]');
    await saveToken(second, 'ExponentPushToken[shared]');

    await applyTo(app, guest, club);
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(sent).toEqual([]);
  });

  it('stops sending to a phone after its owner forgets the token, and only the owner can forget it', async () => {
    const host = await addUser(app);
    const stranger = await addUser(app);
    const guest = await addUser(app);
    const secondGuest = await addUser(app);
    const club = await addClub(app, host);
    const token = 'ExponentPushToken[host-phone]';
    await saveToken(host, token);
    const forget = (userId: string) => app.get(PushService, { strict: false }).forget(userId, token);

    await forget(stranger);
    await applyTo(app, guest, club);
    await vi.waitFor(() => expect(sent).toHaveLength(1));

    await forget(host);
    await applyTo(app, secondGuest, club);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(sent).toHaveLength(1);
  });

  it('saves one push together with the application and with the answer', async () => {
    const prisma = app.get(PrismaService);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
    vi.stubEnv('RABBITMQ_URL', 'amqp://localhost:5999'); // the server only writes to the outbox
    const host = await addUser(app);
    const guest = await addUser(app);
    const club = await addClub(app, host, { title: 'Chess' });

    const { id } = await applyTo(app, guest, club);
    await expect(applyTo(app, guest, club)).rejects.toThrow(AlreadyAppliedException);
    await answer(app, host, id, 'approved');
    await expect(answer(app, host, id, 'declined')).rejects.toThrow(AlreadyReviewedException);

    const pushes = await prisma.$queryRaw<{ payload: object }[]>`SELECT payload FROM "Outbox" WHERE queue = 'push' ORDER BY "createdAt"`;
    expect(pushes.map((row) => row.payload)).toEqual([
      { userId: host, title: 'New request', body: 'Chess' },
      { userId: guest, title: 'You are in', body: 'Chess' },
    ]);
    await prisma.$executeRaw`DELETE FROM "Outbox"`;
  });
});
