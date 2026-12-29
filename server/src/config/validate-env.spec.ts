import { validateApiEnv, validateEnv, validateWorkerEnv } from './validate-env.js';

describe('validateEnv', () => {
  const env = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'secret' };

  it('accepts the required variables and returns them', () => {
    expect(validateEnv(env)).toBe(env);
  });

  it('names every missing variable, and treats an empty value as missing', () => {
    expect(() => validateEnv({ JWT_SECRET: '' })).toThrow('Missing environment variables: DATABASE_URL, JWT_SECRET');
  });
});

describe('validateWorkerEnv', () => {
  const env = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'secret' };

  it('needs the bot token only when the bot is on', () => {
    expect(validateWorkerEnv(env)).toBe(env);
    expect(() => validateWorkerEnv({ ...env, TELEGRAM_BOT_ENABLED: 'true' })).toThrow('Missing environment variables: TELEGRAM_BOT_TOKEN');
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

  const bot = { ...env, TELEGRAM_BOT_ENABLED: 'true', TELEGRAM_BOT_TOKEN: '1:a', TELEGRAM_WEBHOOK_SECRET: 'long_enough-Secret1' };

  it('needs no Telegram settings while the bot is off', () => {
    const off = { ...env, TELEGRAM_BOT_ENABLED: 'false' };

    expect(validateApiEnv(off)).toBe(off);
  });

  it('needs the token and the webhook secret when the bot is on', () => {
    expect(validateApiEnv(bot)).toBe(bot);
    expect(() => validateApiEnv({ ...env, TELEGRAM_BOT_ENABLED: 'true' })).toThrow('Missing environment variables: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET');
  });

  it('refuses a flag that is not true or false, so "1" does not leave the bot off without a word', () => {
    expect(() => validateApiEnv({ ...bot, TELEGRAM_BOT_ENABLED: '1' })).toThrow('TELEGRAM_BOT_ENABLED must be true or false');
  });

  it('refuses a secret that is easy to guess or that Telegram would not accept, and does not print it', () => {
    for (const secret of ['short', 'has spaces in the middle', 'x'.repeat(257)]) {
      const start = () => validateApiEnv({ ...bot, TELEGRAM_WEBHOOK_SECRET: secret });

      expect(start).toThrow('TELEGRAM_WEBHOOK_SECRET must be 16 to 256 letters, digits, _ or -');
      expect(start).not.toThrow(secret);
    }
  });

  it('refuses a time zone that does not exist', () => {
    expect(validateApiEnv({ ...bot, TELEGRAM_TIME_ZONE: 'Europe/Berlin' })).toBeTruthy();
    expect(() => validateApiEnv({ ...bot, TELEGRAM_TIME_ZONE: 'Almaty' })).toThrow('TELEGRAM_TIME_ZONE must be a time zone, such as Asia/Almaty');
  });
});
