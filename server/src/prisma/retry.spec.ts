import { retryOnConflict } from './retry.js';

describe('retryOnConflict', () => {
  const deadlock = Object.assign(new Error('deadlock detected'), { code: 'P2010', meta: { driverAdapterError: { cause: { kind: 'TransactionWriteConflict' } } } });

  it('runs the work once when it succeeds', async () => {
    const work = vi.fn().mockResolvedValue('done');

    await expect(retryOnConflict(work)).resolves.toBe('done');
    expect(work).toHaveBeenCalledOnce();
  });

  it.each([['a raw query', deadlock], ['Prisma itself', Object.assign(new Error('conflict'), { code: 'P2034' })]])('runs the work again after a conflict from %s', async (_from, error) => {
    const work = vi.fn().mockRejectedValueOnce(error).mockResolvedValue('done');

    await expect(retryOnConflict(work)).resolves.toBe('done');
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('gives up after 3 attempts', async () => {
    const work = vi.fn().mockRejectedValue(deadlock);

    await expect(retryOnConflict(work)).rejects.toBe(deadlock);
    expect(work).toHaveBeenCalledTimes(3);
  });

  it.each([new Error('boom'), Object.assign(new Error('unique'), { code: 'P2010', meta: { driverAdapterError: { cause: { kind: 'UniqueConstraintViolation' } } } }), null])('does not repeat any other error: %s', async (error) => {
    const work = vi.fn().mockRejectedValue(error);

    await expect(retryOnConflict(work)).rejects.toBe(error);
    expect(work).toHaveBeenCalledOnce();
  });
});
