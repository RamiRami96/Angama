import { Logger } from '@nestjs/common';
import { EventEmitter } from 'events';
import type { Response } from 'express';
import { RequestLoggerMiddleware } from './request-logger.middleware.js';
import type { AppRequest } from './request.model.js';

describe('RequestLoggerMiddleware', () => {
  const middleware = new RequestLoggerMiddleware();
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  beforeEach(() => vi.clearAllMocks());

  // A fake request and response, and a function that finishes the response with a status code.
  const run = (headers: Record<string, string> = {}, url = '/clubs') => {
    const req = { method: 'GET', originalUrl: url, header: (name: string) => headers[name.toLowerCase()] } as unknown as AppRequest;
    const res = Object.assign(new EventEmitter(), { statusCode: 200, setHeader: vi.fn() });
    const next = vi.fn();

    middleware.use(req, res as unknown as Response, next);

    return { req, res, next, finish: (status: number) => { res.statusCode = status; res.emit('finish'); } };
  };

  it('creates a request id, saves it on the request and sends it back in a header', () => {
    const { req, res, next } = run();

    expect(req.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.setHeader).toHaveBeenCalledWith('x-request-id', req.id);
    expect(next).toHaveBeenCalledOnce();
  });

  it('keeps a safe request id sent by the client', () => {
    expect(run({ 'x-request-id': 'abc-123' }).req.id).toBe('abc-123');
  });

  it('replaces a request id that is unsafe or too long', () => {
    expect(run({ 'x-request-id': 'bad id\nforged line' }).req.id).not.toBe('bad id\nforged line');
    expect(run({ 'x-request-id': 'a'.repeat(65) }).req.id).toHaveLength(36);
  });

  it('logs a finished request with method, path, status, request id and user', () => {
    const { req, finish } = run();
    req.userId = 'u1';

    finish(200);

    expect(log).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^GET /clubs 200 \\d+ms requestId=${req.id} userId=u1$`)));
  });

  it('writes "-" when nobody is logged in', () => {
    run().finish(401);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('userId=-'));
  });

  it('uses the log level that matches the status code', () => {
    run().finish(201);
    run().finish(404);
    run().finish(500);

    expect(log).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('leaves the query string out of the log', () => {
    run({}, '/clubs?search=secret%20name&date=2030-01-01').finish(200);

    expect(log).toHaveBeenCalledWith(expect.not.stringContaining('secret'));
    expect(log).toHaveBeenCalledWith(expect.stringContaining('GET /clubs 200'));
  });
});
