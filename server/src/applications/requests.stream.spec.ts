import type { Application } from '../generated/prisma/client.js';
import type { CacheService } from '../cache/cache.service.js';
import { RequestsStream } from './requests.stream.js';

describe('RequestsStream', () => {
  const item = (id: string) => ({ id, clubId: 'c1', userId: 'u2', message: 'hi' }) as Application;
  const cache = { subscribe: vi.fn(), publish: vi.fn() };
  let deliver: (message: string) => void;
  let stream: RequestsStream;

  beforeEach(async () => {
    vi.resetAllMocks();
    cache.subscribe.mockImplementation(async (_channel: string, handler: typeof deliver) => { deliver = handler; });
    cache.publish.mockImplementation(async (_channel: string, message: string) => deliver(message));
    stream = new RequestsStream(cache as unknown as CacheService);
    stream.onModuleInit();
  });

  it('sends a request event to the host it belongs to', async () => {
    const received: unknown[] = [];
    stream.forHost('host').subscribe((event) => received.push(event));

    stream.emit('host', item('a1'));
    await Promise.resolve();

    expect(received).toEqual([{ type: 'request', data: item('a1') }]);
  });

  it('does not send requests of other hosts', () => {
    const received: unknown[] = [];
    stream.forHost('host').subscribe((event) => received.push(event));

    stream.emit('other', item('a1'));

    expect(received).toEqual([]);
  });

  it('sends to every open connection of the same host', async () => {
    const first: unknown[] = [];
    const second: unknown[] = [];
    stream.forHost('host').subscribe((event) => first.push(event));
    stream.forHost('host').subscribe((event) => second.push(event));

    stream.emit('host', item('a1'));
    await Promise.resolve();

    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
  });

  it('ends every open stream when the app shuts down', () => {
    let finished = 0;
    stream.forHost('host').subscribe({ complete: () => finished++ });
    stream.forHost('other').subscribe({ complete: () => finished++ });

    stream.onModuleDestroy();

    expect(finished).toBe(2);
  });

  it('stops sending after the host disconnects', () => {
    const received: unknown[] = [];
    const subscription = stream.forHost('host').subscribe((event) => received.push(event));

    subscription.unsubscribe();
    stream.emit('host', item('a1'));

    expect(received).toEqual([]);
  });

  it('sends the event through Redis, so a server that did not receive the request still delivers it', async () => {
    const received: unknown[] = [];
    stream.forHost('host').subscribe((event) => received.push(event));

    deliver(JSON.stringify({ hostId: 'host', application: item('from-another-server') }));

    expect(cache.publish).not.toHaveBeenCalled();
    expect(received).toEqual([{ type: 'request', data: item('from-another-server') }]);
  });

  it('publishes to Redis instead of sending directly', () => {
    stream.emit('host', item('a1'));

    expect(cache.publish).toHaveBeenCalledWith('requests', JSON.stringify({ hostId: 'host', application: item('a1') }));
  });

  it('still sends to its own connections when Redis is down', async () => {
    cache.publish.mockRejectedValueOnce(new Error('Redis is down'));
    const received: unknown[] = [];
    stream.forHost('host').subscribe((event) => received.push(event));

    stream.emit('host', item('a1'));

    await vi.waitFor(() => expect(received).toHaveLength(1));
  });
});
