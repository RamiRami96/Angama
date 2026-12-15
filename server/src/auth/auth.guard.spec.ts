import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard.js';

describe('AuthGuard', () => {
  const jwt = { verifyAsync: vi.fn() };
  let guard: AuthGuard;

  const contextWith = (request: object) =>
    ({ switchToHttp: () => ({ getRequest: () => request }) }) as unknown as ExecutionContext;

  beforeEach(() => {
    vi.resetAllMocks();
    guard = new AuthGuard(jwt as unknown as JwtService);
  });

  it('rejects a request without Authorization header', async () => {
    await expect(guard.canActivate(contextWith({ headers: {} }))).rejects.toThrow(UnauthorizedException);
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('rejects a non-Bearer scheme', async () => {
    const request = { headers: { authorization: 'Basic abc' } };

    await expect(guard.canActivate(contextWith(request))).rejects.toThrow(UnauthorizedException);
  });

  it('rejects "Bearer" with no token', async () => {
    const request = { headers: { authorization: 'Bearer' } };

    await expect(guard.canActivate(contextWith(request))).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an invalid or expired token', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));
    const request = { headers: { authorization: 'Bearer bad' } };

    await expect(guard.canActivate(contextWith(request))).rejects.toThrow('Log in first');
  });

  it('accepts a valid token and stores the user id on the request', async () => {
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1' });
    const request: { headers: object; userId?: string } = { headers: { authorization: 'Bearer good' } };

    await expect(guard.canActivate(contextWith(request))).resolves.toBe(true);
    expect(jwt.verifyAsync).toHaveBeenCalledWith('good');
    expect(request.userId).toBe('u1');
  });
});
