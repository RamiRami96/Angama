import { Logger } from '@nestjs/common';
import type { OutboxService } from '../outbox/outbox.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { PUSH_QUEUE, PushService } from './push.service.js';

describe('PushService', () => {
  const prisma = { $queryRaw: vi.fn(), $executeRaw: vi.fn() };
  const outbox = { add: vi.fn() };
  const fetchMock = vi.fn();
  let error: ReturnType<typeof vi.spyOn>;
  let service: PushService;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
    vi.stubGlobal('fetch', fetchMock);
    error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    service = new PushService(prisma as unknown as PrismaService, outbox as unknown as OutboxService);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const expo = (data: unknown[]) => ({ ok: true, status: 200, json: async () => ({ data }) });

  it('saves the token for the user, and moves it when another user logs in on the phone', async () => {
    await service.register('u1', 'ExponentPushToken[abc]');

    expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual(['ExponentPushToken[abc]', 'u1']);
  });

  it('puts the push in the outbox, with the given transaction, when RabbitMQ is on', async () => {
    vi.stubEnv('RABBITMQ_URL', 'amqp://localhost');

    const push = { userId: 'u1', title: 'New request', body: 'Chess' };
    const tx = { $executeRaw: vi.fn() };

    await service.queue(push, tx as never);
    service.sendNow(push);

    expect(outbox.add).toHaveBeenCalledOnce();
    expect(outbox.add).toHaveBeenCalledWith(PUSH_QUEUE, push, tx);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends right away without RabbitMQ, and a failure does not reach the caller', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ token: 'ExponentPushToken[abc]' }]);
    fetchMock.mockRejectedValueOnce(new Error('offline'));

    const push = { userId: 'u1', title: 'New request', body: 'Chess' };

    await service.queue(push, prisma as never);
    expect(outbox.add).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    expect(() => service.sendNow(push)).not.toThrow();

    await vi.waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringContaining('offline')));
  });

  describe('deliver', () => {
    const push = { userId: 'u1', title: 'You are in', body: 'Chess' };

    it('does nothing when the user has no phone registered', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([]);

      await service.deliver(push);

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('sends one message to every phone of the user', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ token: 'ExponentPushToken[a]' }, { token: 'ExponentPushToken[b]' }]);
      fetchMock.mockResolvedValueOnce(expo([{ status: 'ok' }, { status: 'ok' }]));

      await service.deliver(push);

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://exp.host/--/api/v2/push/send');
      expect(JSON.parse(init.body)).toEqual([
        { to: 'ExponentPushToken[a]', title: 'You are in', body: 'Chess', sound: 'default' },
        { to: 'ExponentPushToken[b]', title: 'You are in', body: 'Chess', sound: 'default' },
      ]);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('deletes a token that Expo says is no longer registered', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ token: 'ExponentPushToken[a]' }, { token: 'ExponentPushToken[b]' }]);
      fetchMock.mockResolvedValueOnce(expo([{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }]));

      await service.deliver(push);

      expect(prisma.$executeRaw.mock.calls[0][1]).toEqual(['ExponentPushToken[b]']);
    });

    it('throws when Expo answers with an error, so the queue retries the job', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ token: 'ExponentPushToken[a]' }]);
      fetchMock.mockResolvedValueOnce({ ok: false, status: 503 });

      await expect(service.deliver(push)).rejects.toThrow('Expo answered 503');
    });
  });
});
