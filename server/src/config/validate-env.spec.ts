import { validateEnv } from './validate-env.js';

describe('validateEnv', () => {
  const env = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'secret' };

  it('accepts the required variables and returns them', () => {
    expect(validateEnv(env)).toBe(env);
  });

  it('names every missing variable, and treats an empty value as missing', () => {
    expect(() => validateEnv({ JWT_SECRET: '' })).toThrow('Missing environment variables: DATABASE_URL, JWT_SECRET');
  });
});
