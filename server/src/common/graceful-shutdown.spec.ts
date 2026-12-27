import type { HttpAdapterHost } from '@nestjs/core';
import { GracefulShutdown } from './graceful-shutdown.js';

describe('GracefulShutdown', () => {
  const server = { close: vi.fn(), closeIdleConnections: vi.fn() };
  const host = { httpAdapter: { getHttpServer: () => server } } as unknown as HttpAdapterHost;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('stops accepting connections and waits until the server has closed, closing idle connections meanwhile', async () => {
    let closed!: () => void;
    server.close.mockImplementation((callback: () => void) => { closed = callback; });
    let done = false;
    const waiting = new GracefulShutdown(host).beforeApplicationShutdown().then(() => { done = true; });

    await vi.advanceTimersByTimeAsync(1000);
    expect(done).toBe(false);
    expect(server.closeIdleConnections).toHaveBeenCalled();

    closed();
    await waiting;
    expect(done).toBe(true);
  });

  it('first keeps answering for SHUTDOWN_DELAY_MS, so the load balancer can see that it is not ready', async () => {
    vi.stubEnv('SHUTDOWN_DELAY_MS', '5000');
    server.close.mockImplementation((callback: () => void) => callback());
    const shutdown = new GracefulShutdown(host);
    expect(shutdown.shuttingDown).toBe(false);

    const waiting = shutdown.beforeApplicationShutdown();
    await vi.advanceTimersByTimeAsync(4900);
    expect(shutdown.shuttingDown).toBe(true);
    expect(server.close).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(100);
    await waiting;
    expect(server.close).toHaveBeenCalled();
  });

  it('gives up after 8 seconds', async () => {
    server.close.mockImplementation(() => undefined);
    const waiting = new GracefulShutdown(host).beforeApplicationShutdown();

    await vi.advanceTimersByTimeAsync(8000);

    await expect(waiting).resolves.toBeUndefined();
  });
});
