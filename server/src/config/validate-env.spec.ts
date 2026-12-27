import { validateApiEnv, validateEnv } from './validate-env.js';

describe('validateEnv', () => {
  const env = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'secret' };

  it('accepts the required variables and returns them', () => {
    expect(validateEnv(env)).toBe(env);
  });

  it('names every missing variable, and treats an empty value as missing', () => {
    expect(() => validateEnv({ JWT_SECRET: '' })).toThrow('Missing environment variables: DATABASE_URL, JWT_SECRET');
  });
});

describe('validateApiEnv', () => {
  const env = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'secret' };

  it('needs no bucket in development', () => {
    expect(validateApiEnv(env)).toBe(env);
  });

  it('needs a bucket in production, because every server has its own disk', () => {
    expect(() => validateApiEnv({ ...env, NODE_ENV: 'production' })).toThrow('Missing environment variables: S3_BUCKET, S3_PUBLIC_URL');
  });

  it('starts in production with a bucket, or when all servers share the uploads folder', () => {
    const bucket = { ...env, NODE_ENV: 'production', S3_BUCKET: 'angama', S3_PUBLIC_URL: 'https://files.test' };
    const shared = { ...env, NODE_ENV: 'production', SHARED_UPLOADS: 'true' };

    expect(validateApiEnv(bucket)).toBe(bucket);
    expect(validateApiEnv(shared)).toBe(shared);
  });
});
