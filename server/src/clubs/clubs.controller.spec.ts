import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { ClubsController } from './clubs.controller.js';
import type { ClubsService } from './clubs.service.js';
import type { CreateClubDto } from './dto/create-club.dto.js';

describe('ClubsController', () => {
  const service = { findAll: vi.fn(), findOne: vi.fn(), create: vi.fn(), remove: vi.fn() };
  const req = { userId: 'u1' };
  let controller: ClubsController;

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new ClubsController(service as unknown as ClubsService);
  });

  it('is protected by AuthGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ClubsController)).toEqual(expect.arrayContaining([AuthGuard]));
  });

  it('findAll passes the filters and the user id', async () => {
    service.findAll.mockResolvedValue(['club']);

    await expect(controller.findAll({ online: 'true' }, req)).resolves.toEqual(['club']);
    expect(service.findAll).toHaveBeenCalledWith({ online: 'true' }, 'u1');
  });

  it('findOne passes the club id and the user id', async () => {
    service.findOne.mockResolvedValue('club');

    await expect(controller.findOne('c1', req)).resolves.toBe('club');
    expect(service.findOne).toHaveBeenCalledWith('c1', 'u1');
  });

  it('create passes the body and the user id', async () => {
    const dto = { title: 'Zebra' } as CreateClubDto;
    service.create.mockResolvedValue('club');

    await expect(controller.create(dto, req)).resolves.toBe('club');
    expect(service.create).toHaveBeenCalledWith(dto, 'u1');
  });

  it('remove passes the club id and the user id', async () => {
    service.remove.mockResolvedValue('club');

    await expect(controller.remove('c1', req)).resolves.toBe('club');
    expect(service.remove).toHaveBeenCalledWith('c1', 'u1');
  });
});
