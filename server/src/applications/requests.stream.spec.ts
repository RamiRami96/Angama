import type { Application } from '../generated/prisma/client.js';
import { RequestsStream } from './requests.stream.js';

describe('RequestsStream', () => {
  const item = (id: string) => ({ id, clubId: 'c1', userId: 'u2', message: 'hi' }) as Application;
  let stream: RequestsStream;

  beforeEach(() => {
    stream = new RequestsStream();
  });

  it('sends a request event to the host it belongs to', () => {
    const received: unknown[] = [];
    stream.forHost('host').subscribe((event) => received.push(event));

    stream.emit('host', item('a1'));

    expect(received).toEqual([{ type: 'request', data: item('a1') }]);
  });

  it('does not send requests of other hosts', () => {
    const received: unknown[] = [];
    stream.forHost('host').subscribe((event) => received.push(event));

    stream.emit('other', item('a1'));

    expect(received).toEqual([]);
  });

  it('sends to every open connection of the same host', () => {
    const first: unknown[] = [];
    const second: unknown[] = [];
    stream.forHost('host').subscribe((event) => first.push(event));
    stream.forHost('host').subscribe((event) => second.push(event));

    stream.emit('host', item('a1'));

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
});
