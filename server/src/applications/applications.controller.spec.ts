import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { ApplicationsController } from './applications.controller.js';
import type { ApplicationsService } from './applications.service.js';

describe('ApplicationsController', () => {
  const service = {
    apply: vi.fn(),
    findRequests: vi.fn(),
    review: vi.fn(),
    withdraw: vi.fn(),
    leave: vi.fn(),
  };
  const req = { userId: 'u1' };
  let controller: ApplicationsController;

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new ApplicationsController(service as unknown as ApplicationsService);
  });

  it('is protected by AuthGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ApplicationsController)).toEqual(expect.arrayContaining([AuthGuard]));
  });

  it('apply passes club id, user id and body', async () => {
    service.apply.mockResolvedValue('result');

    await expect(controller.apply('c1', req, { message: 'hi' })).resolves.toBe('result');
    expect(service.apply).toHaveBeenCalledWith('c1', 'u1', { message: 'hi' });
  });

  it('findRequests passes club id, user id and page', async () => {
    service.findRequests.mockResolvedValue('result');

    await expect(controller.findRequests('c1', '2', req)).resolves.toBe('result');
    expect(service.findRequests).toHaveBeenCalledWith('c1', 'u1', '2');
  });

  it('review passes request id, user id and body', async () => {
    service.review.mockResolvedValue('result');

    await expect(controller.review('a1', { status: 'approved' }, req)).resolves.toBe('result');
    expect(service.review).toHaveBeenCalledWith('a1', 'u1', { status: 'approved' });
  });

  it('withdraw passes application id and user id', async () => {
    service.withdraw.mockResolvedValue('result');

    await expect(controller.withdraw('a1', req)).resolves.toBe('result');
    expect(service.withdraw).toHaveBeenCalledWith('a1', 'u1');
  });

  it('leave passes club id and user id', async () => {
    service.leave.mockResolvedValue('result');

    await expect(controller.leave('c1', req)).resolves.toBe('result');
    expect(service.leave).toHaveBeenCalledWith('c1', 'u1');
  });
});
