import { buildQuery } from './query';

describe('buildQuery', () => {
  it('skips empty, false and undefined values', () => {
    expect(buildQuery({ type: 'game', q: '', online: false, week: undefined })).toBe('?type=game');
  });

  it('keeps true flags and numbers', () => {
    expect(buildQuery({ online: true, page: 2 })).toBe('?online=true&page=2');
  });

  it('returns an empty string without params', () => {
    expect(buildQuery()).toBe('');
  });

  it('encodes values', () => {
    expect(buildQuery({ q: 'a b' })).toBe('?q=a%20b');
  });
});
