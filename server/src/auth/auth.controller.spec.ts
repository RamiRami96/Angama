import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

describe('AuthController', () => {
  const service = { register: vi.fn(), login: vi.fn() };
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
});
