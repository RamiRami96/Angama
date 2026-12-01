import { getInitials } from './getInitials';

describe('getInitials', () => {
  it('uses the first letters of two words', () => {
    expect(getInitials('Aidar Nurlan')).toBe('AN');
  });

  it('works with one word and extra spaces', () => {
    expect(getInitials('  dias ')).toBe('D');
  });

  it('falls back to ? for an empty name', () => {
    expect(getInitials('   ')).toBe('?');
  });
});
