import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

describe('AuthController', () => {
  const service = { register: vi.fn(), login: vi.fn(), verifyEmail: vi.fn(), resendVerification: vi.fn(), forgotPassword: vi.fn(), resetPassword: vi.fn() };
  let controller: AuthController;

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new AuthController(service as unknown as AuthService);
  });

  it('register passes the body to the service', async () => {
    const dto = { name: 'Mira', email: 'mira@x.io', password: 'password123', interests: ['English'] };
    service.register.mockResolvedValue('result');

    await expect(controller.register(dto)).resolves.toBe('result');
    expect(service.register).toHaveBeenCalledWith(dto);
  });

  it('login passes the body to the service', async () => {
    const dto = { email: 'mira@x.io', password: 'password123' };
    service.login.mockResolvedValue('result');

    await expect(controller.login(dto)).resolves.toBe('result');
    expect(service.login).toHaveBeenCalledWith(dto);
  });

  it('verifyEmail passes the token to the service', async () => {
    service.verifyEmail.mockResolvedValue('result');

    await expect(controller.verifyEmail({ token: 't' })).resolves.toBe('result');
    expect(service.verifyEmail).toHaveBeenCalledWith({ token: 't' });
  });

  it('resendVerification uses the id of the logged-in user', async () => {
    service.resendVerification.mockResolvedValue('result');

    await expect(controller.resendVerification({ userId: 'u1' })).resolves.toBe('result');
    expect(service.resendVerification).toHaveBeenCalledWith('u1');
  });

  it('forgotPassword passes the email to the service', async () => {
    service.forgotPassword.mockResolvedValue('result');

    await expect(controller.forgotPassword({ email: 'm@x.io' })).resolves.toBe('result');
    expect(service.forgotPassword).toHaveBeenCalledWith({ email: 'm@x.io' });
  });

  it('resetPassword passes the token and the new password to the service', async () => {
    service.resetPassword.mockResolvedValue('result');

    await expect(controller.resetPassword({ token: 't', password: 'new-password1' })).resolves.toBe('result');
    expect(service.resetPassword).toHaveBeenCalledWith({ token: 't', password: 'new-password1' });
  });
});
