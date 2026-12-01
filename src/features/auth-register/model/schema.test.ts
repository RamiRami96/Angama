import { registerSchema } from './schema';

const valid = { name: 'Aidar', email: 'a@b.co', password: 'password1', interests: ['English'] };

describe('registerSchema', () => {
  it('accepts valid values', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });

  it('trims the name and rejects a one letter name', () => {
    expect(registerSchema.safeParse({ ...valid, name: ' A ' }).error?.issues[0].message).toBe('Enter your name');
  });

  it('needs at least one interest', () => {
    const result = registerSchema.safeParse({ ...valid, interests: [] });
    expect(result.error?.issues[0].message).toBe('Pick at least one interest');
  });
});
