import { Logger } from '@nestjs/common';
import { catchSentryEvents, stopSentry } from '../../test/fake-sentry.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { Reminders } from './reminders.js';

describe('Reminders', () => {
  afterEach(async () => {
    await stopSentry();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('tells Sentry when they cannot be queued, and does not stop the worker', async () => {
    vi.stubEnv('TELEGRAM_BOT_ENABLED', 'true');
    vi.stubEnv('RABBITMQ_URL', 'amqp://x');
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const events = catchSentryEvents();

    await new Reminders({ $executeRaw: vi.fn().mockRejectedValue(new Error('no database')) } as unknown as PrismaService).run();

    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0]).toMatchObject({ tags: { job: 'reminders' }, exception: { values: [{ value: 'no database' }] } });
  });
});
