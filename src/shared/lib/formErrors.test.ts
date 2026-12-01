import { collectErrorMessages, getFormBanner } from './formErrors';

describe('collectErrorMessages', () => {
  it('returns the message of every invalid field', () => {
    const errors = { email: { type: 'x', message: 'Bad email' }, name: { type: 'x', message: 'Short' } };
    expect(collectErrorMessages(errors)).toEqual(['Bad email', 'Short']);
  });

  it('returns an empty list when valid', () => {
    expect(collectErrorMessages({})).toEqual([]);
  });
});

describe('getFormBanner', () => {
  it('counts field messages in the title', () => {
    expect(getFormBanner(['a', 'b'], null)).toEqual({ title: 'Fix 2 things to continue', messages: ['a', 'b'] });
  });

  it('uses singular for one message', () => {
    expect(getFormBanner(['a'], null)?.title).toBe('Fix 1 thing to continue');
  });

  it('shows a server error as the title', () => {
    expect(getFormBanner([], 'Wrong email or password')).toEqual({ title: 'Wrong email or password', messages: [] });
  });

  it('returns null when there is nothing to show', () => {
    expect(getFormBanner([], null)).toBeNull();
  });
});
