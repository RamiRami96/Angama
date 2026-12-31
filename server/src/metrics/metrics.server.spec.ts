import type { AddressInfo } from 'node:net';
import { MetricsServer } from './metrics.server.js';

describe('MetricsServer', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('serves only the metrics', async () => {
    vi.stubEnv('METRICS_PORT', '0'); // any free port
    const metrics = new MetricsServer();
    metrics.onModuleInit();
    await vi.waitFor(() => expect(metrics.server?.address()).toBeTruthy());
    const url = `http://127.0.0.1:${(metrics.server!.address() as AddressInfo).port}`;

    const res = await fetch(`${url}/metrics`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(await res.text()).toContain('telegram_messages_total{result="sent"} 0');
    expect((await fetch(`${url}/other`)).status).toBe(404);

    metrics.onApplicationShutdown();
    await expect(fetch(`${url}/metrics`)).rejects.toThrow();
  });

  it('opens no port without METRICS_PORT', () => {
    vi.stubEnv('METRICS_PORT', '');
    const metrics = new MetricsServer();
    metrics.onModuleInit();

    expect(metrics.server).toBeUndefined();
  });
});
