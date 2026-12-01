import { loginSchema } from './schema';

describe('loginSchema', () => {
  it('accepts a valid email and password', () => {
    expect(loginSchema.safeParse({ email: 'you@example.com', password: 'password1' }).success).toBe(true);
  });

  it('rejects a bad email with the design message', () => {
    const result = loginSchema.safeParse({ email: 'nope', password: 'password1' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe('Enter a valid email, like you@example.com');
  });

  it('rejects a short password', () => {
    const result = loginSchema.safeParse({ email: 'you@example.com', password: 'short' });
    expect(result.error?.issues[0].message).toBe('Password needs at least 8 characters');
  });
});
