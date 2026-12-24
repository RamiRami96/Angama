import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { AuthGuard } from '../auth/auth.guard.js';
import type { PushService } from '../push/push.service.js';
import { MeController } from './me.controller.js';
import type { MeService } from './me.service.js';

describe('MeController', () => {
  const service = {
    findMe: vi.fn(),
    update: vi.fn(),
    findAllApplications: vi.fn(),
    findGoing: vi.fn(),
    uploadAvatar: vi.fn(),
    remove: vi.fn(),
  };
  const push = { register: vi.fn(), forget: vi.fn() };
  const req = { userId: 'u1' };
  let controller: MeController;

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new MeController(service as unknown as MeService, push as unknown as PushService);
  });

  it('is protected by AuthGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, MeController)).toEqual(expect.arrayContaining([AuthGuard]));
  });

  it('findMe passes the user id', async () => {
    service.findMe.mockResolvedValue('me');

    await expect(controller.findMe(req)).resolves.toBe('me');
    expect(service.findMe).toHaveBeenCalledWith('u1');
  });

  it('update passes the user id and the body', async () => {
    const dto = { name: 'New Name', email: 'a@b.io', city: 'Almaty', interests: ['English'] };
    service.update.mockResolvedValue('me');

    await expect(controller.update(dto, req)).resolves.toBe('me');
    expect(service.update).toHaveBeenCalledWith('u1', dto);
  });

  it('findApplications passes the user id', async () => {
    service.findAllApplications.mockResolvedValue([]);

    await expect(controller.findApplications(req)).resolves.toEqual([]);
    expect(service.findAllApplications).toHaveBeenCalledWith('u1');
  });

  it('findGoing passes the user id and the cursor', async () => {
    service.findGoing.mockResolvedValue('page');

    await expect(controller.findGoing('next', req)).resolves.toBe('page');
    expect(service.findGoing).toHaveBeenCalledWith('u1', 'next');
  });

  it('uploadAvatar passes the user id and the file', async () => {
    const file = { buffer: Buffer.from('x'), mimetype: 'image/png', size: 1 };
    service.uploadAvatar.mockResolvedValue('me');

    await expect(controller.uploadAvatar(file, req)).resolves.toBe('me');
    expect(service.uploadAvatar).toHaveBeenCalledWith('u1', file);
  });

  it('remove deletes the current user', async () => {
    await controller.remove({ password: 'password123' }, req);

    expect(service.remove).toHaveBeenCalledWith('u1', 'password123');
  });

  it('registerPushToken saves the token for the current user', async () => {
    await controller.registerPushToken({ token: 'ExponentPushToken[abc]' }, req);

    expect(push.register).toHaveBeenCalledWith('u1', 'ExponentPushToken[abc]');
  });

  it('forgetPushToken removes the token for the current user', async () => {
    await controller.forgetPushToken('ExponentPushToken[abc]', req);

    expect(push.forget).toHaveBeenCalledWith('u1', 'ExponentPushToken[abc]');
  });
});
