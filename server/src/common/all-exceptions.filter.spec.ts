import { ArgumentsHost, ConflictException, HttpException, Logger } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();
  const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  beforeEach(() => vi.clearAllMocks());

  // Runs the filter with a fake request and response, returns what was sent.
  const catchWith = (exception: unknown, request: object = {}) => {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const setHeader = vi.fn();
    const req: Record<string, unknown> = { id: 'req-1', method: 'POST', originalUrl: '/clubs?x=1', ...request };
    const host = { switchToHttp: () => ({ getResponse: () => ({ status, setHeader }), getRequest: () => req }) } as unknown as ArgumentsHost;

    filter.catch(exception, host);

    return { setHeader, status: status.mock.calls[0][0] as number, body: json.mock.calls[0][0] as Record<string, unknown> };
  };

  it('keeps the status and body of an HttpException and adds the request id', () => {
    const { status, body } = catchWith(new ConflictException('You already host a club'));

    expect(status).toBe(409);
    expect(body).toEqual({ statusCode: 409, message: 'You already host a club', error: 'Conflict', requestId: 'req-1' });
    expect(error).not.toHaveBeenCalled();
  });

  it('keeps the list of messages from validation errors', () => {
    const { status, body } = catchWith(new HttpException({ statusCode: 400, message: ['email must be an email'], error: 'Bad Request' }, 400));

    expect(status).toBe(400);
    expect(body.message).toEqual(['email must be an email']);
  });

  it('handles an HttpException that has a plain string as its response', () => {
    const { body } = catchWith(new HttpException('Teapot', 418));

    expect(body).toEqual({ statusCode: 418, message: 'Teapot', requestId: 'req-1' });
  });

  it('answers 400 for a client error raised by Express, such as broken JSON', () => {
    const { status, body } = catchWith(Object.assign(new SyntaxError('Unexpected token'), { status: 400 }));

    expect(status).toBe(400);
    expect(body).toEqual({ statusCode: 400, message: 'Unexpected token', requestId: 'req-1' });
    expect(error).not.toHaveBeenCalled();
  });

  it('hides the details of an unexpected error from the client and logs them', () => {
    const boom = new Error('connection to database lost: password=hunter2');

    const { status, body } = catchWith(boom);

    expect(status).toBe(500);
    expect(body).toEqual({ statusCode: 500, message: 'Internal server error', requestId: 'req-1' });
    expect(error).toHaveBeenCalledWith(expect.stringContaining('POST /clubs requestId=req-1 connection to database lost'), boom.stack);
  });

  it('leaves the query string out of the error log', () => {
    catchWith(new Error('boom'));

    expect(error).toHaveBeenCalledWith(expect.not.stringContaining('x=1'), expect.anything());
  });

  it('makes a request id when the middleware never ran, and sends it in the header too', () => {
    const { body, setHeader } = catchWith(Object.assign(new SyntaxError('bad json'), { status: 400 }), { id: undefined });

    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(setHeader).toHaveBeenCalledWith('x-request-id', body.requestId);
  });

  it('does not touch the header when the request already has an id', () => {
    expect(catchWith(new Error('boom')).setHeader).not.toHaveBeenCalled();
  });

  it('handles a thrown value that is not an Error', () => {
    const { status, body } = catchWith('just a string');

    expect(status).toBe(500);
    expect(body.message).toBe('Internal server error');
    expect(error).toHaveBeenCalledWith(expect.stringContaining('just a string'), undefined);
  });
});
