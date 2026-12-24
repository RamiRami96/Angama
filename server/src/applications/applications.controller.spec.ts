import { firstValueFrom } from 'rxjs';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import type { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { Application } from '../generated/prisma/client.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { ApplicationsController } from './applications.controller.js';
import { RequestsStream } from './requests.stream.js';
import type { CacheService } from '../cache/cache.service.js';
import { ApplyToClubCommand } from './commands/apply-to-club.command.js';
import { LeaveClubCommand } from './commands/leave-club.command.js';
import { ReviewRequestCommand } from './commands/review-request.command.js';
import { WithdrawApplicationCommand } from './commands/withdraw-application.command.js';
import { FindRequestsQuery } from './queries/find-requests.query.js';

describe('ApplicationsController', () => {
  const commandBus = { execute: vi.fn() };
  const queryBus = { execute: vi.fn() };
  const req = { userId: 'u1' };
  let stream: RequestsStream;
  let controller: ApplicationsController;

  const cache = { subscribe: vi.fn(), publish: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    let deliver: (message: string) => void = () => undefined;
    cache.subscribe.mockImplementation(async (_channel: string, handler: typeof deliver) => { deliver = handler; });
    cache.publish.mockImplementation(async (_channel: string, message: string) => deliver(message));
    stream = new RequestsStream(cache as unknown as CacheService);
    stream.onModuleInit();
    controller = new ApplicationsController(commandBus as unknown as CommandBus, queryBus as unknown as QueryBus, stream);
  });

  it('is protected by AuthGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, ApplicationsController)).toEqual(expect.arrayContaining([AuthGuard]));
  });

  it('apply sends an ApplyToClubCommand with club id, user id and message', async () => {
    commandBus.execute.mockResolvedValue('result');

    await expect(controller.apply('c1', req, { message: 'hi' })).resolves.toBe('result');
    expect(commandBus.execute).toHaveBeenCalledWith(new ApplyToClubCommand('c1', 'u1', 'hi'));
  });

  it('findRequests sends a FindRequestsQuery with club id, user id and cursor', async () => {
    queryBus.execute.mockResolvedValue('result');

    await expect(controller.findRequests('c1', 'next', req)).resolves.toBe('result');
    expect(queryBus.execute).toHaveBeenCalledWith(new FindRequestsQuery('c1', 'u1', 'next'));
  });

  it('review sends a ReviewRequestCommand with request id, user id and status', async () => {
    commandBus.execute.mockResolvedValue('result');

    await expect(controller.review('a1', { status: 'approved' }, req)).resolves.toBe('result');
    expect(commandBus.execute).toHaveBeenCalledWith(new ReviewRequestCommand('a1', 'u1', 'approved'));
  });

  it('withdraw sends a WithdrawApplicationCommand with application id and user id', async () => {
    commandBus.execute.mockResolvedValue('result');

    await expect(controller.withdraw('a1', req)).resolves.toBe('result');
    expect(commandBus.execute).toHaveBeenCalledWith(new WithdrawApplicationCommand('a1', 'u1'));
  });

  it('leave sends a LeaveClubCommand with club id and user id', async () => {
    commandBus.execute.mockResolvedValue('result');

    await expect(controller.leave('c1', req)).resolves.toBe('result');
    expect(commandBus.execute).toHaveBeenCalledWith(new LeaveClubCommand('c1', 'u1'));
  });

  it('streamRequests sends the requests of the current host', async () => {
    const item = { id: 'a1', clubId: 'c1', userId: 'u2', message: 'hi' } as Application;
    const next = firstValueFrom(controller.streamRequests(req));

    stream.emit('u1', item);

    await expect(next).resolves.toEqual({ type: 'request', data: item });
  });
});
