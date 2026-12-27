import { isUnavailable } from './unavailable.js';

const raw = (originalCode: string) => Object.assign(new Error('failed'), { code: 'P2010', meta: { driverAdapterError: { cause: { originalCode } } } });

describe('isUnavailable', () => {
  it.each([
    raw('57014'),
    raw('55P03'),
    raw('53300'),
    Object.assign(new Error('no transaction'), { code: 'P2028' }),
    new Error('timeout exceeded when trying to connect'),
    new Error('Raw query failed. Code: `08P01`. Message: `query_wait_timeout`'),
  ])('says yes when the database is busy: %s', (error) => {
    expect(isUnavailable(error)).toBe(true);
  });

  it.each([raw('23505'), new Error('boom'), 'text', null, undefined])('says no for any other error: %s', (error) => {
    expect(isUnavailable(error)).toBe(false);
  });
});
