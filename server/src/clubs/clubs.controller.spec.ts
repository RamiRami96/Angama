import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import type { CommandBus, QueryBus } from '@nestjs/cqrs';
import { AuthGuard } from '../auth/auth.guard.js';
import { ClubsController } from './clubs.controller.js';
import { CreateClubCommand } from './commands/create-club.command.js';
import { DeleteClubCommand } from './commands/delete-club.command.js';
import type { CreateClubDto } from './dto/create-club.dto.js';
import { FindClubQuery } from './queries/find-club.query.js';
import { FindClubStatsQuery } from './queries/find-club-stats.query.js';
import { FindClubsQuery } from './queries/find-clubs.query.js';

describe('ClubsController', () => {
  const commandBus = { execute: vi.fn() };
  const queryBus = { execute: vi.fn() };
  const req = { userId: 'u1' };
  let controller: ClubsController;

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new ClubsController(commandBus as unknown as CommandBus, queryBus as unknown as QueryBus);
  });

  it('is protected by AuthGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ClubsController)).toEqual(expect.arrayContaining([AuthGuard]));
  });

  it('findAll sends a FindClubsQuery with the filters and the user id', async () => {
    queryBus.execute.mockResolvedValue(['club']);

    await expect(controller.findAll({ type: 'game' }, req)).resolves.toEqual(['club']);
    expect(queryBus.execute).toHaveBeenCalledWith(new FindClubsQuery({ type: 'game' }, 'u1'));
  });

  it('findOne sends a FindClubQuery with the club id and the user id', async () => {
    queryBus.execute.mockResolvedValue('club');

    await expect(controller.findOne('c1', req)).resolves.toBe('club');
    expect(queryBus.execute).toHaveBeenCalledWith(new FindClubQuery('c1', 'u1'));
  });

  it('findStats sends a FindClubStatsQuery with the club id and the user id', async () => {
    queryBus.execute.mockResolvedValue('stats');

    await expect(controller.findStats('c1', req)).resolves.toBe('stats');
    expect(queryBus.execute).toHaveBeenCalledWith(new FindClubStatsQuery('c1', 'u1'));
  });

  it('create sends a CreateClubCommand, then loads the new club with a FindClubQuery', async () => {
    const dto = { title: 'Zebra' } as CreateClubDto;
    commandBus.execute.mockResolvedValue('c1');
    queryBus.execute.mockResolvedValue('club');

    await expect(controller.create(dto, req)).resolves.toBe('club');
    expect(commandBus.execute).toHaveBeenCalledWith(new CreateClubCommand('u1', dto));
    expect(queryBus.execute).toHaveBeenCalledWith(new FindClubQuery('c1', 'u1'));
  });

  it('create does not load a club when the command fails', async () => {
    commandBus.execute.mockRejectedValue(new Error('You already host a club'));

    await expect(controller.create({} as CreateClubDto, req)).rejects.toThrow('You already host a club');
    expect(queryBus.execute).not.toHaveBeenCalled();
  });

  it('remove sends a DeleteClubCommand with the club id and the user id', async () => {
    commandBus.execute.mockResolvedValue('club');

    await expect(controller.remove('c1', req)).resolves.toBe('club');
    expect(commandBus.execute).toHaveBeenCalledWith(new DeleteClubCommand('c1', 'u1'));
  });
});
