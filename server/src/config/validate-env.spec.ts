import { validateApiEnv, validateEnv, validateWorkerEnv } from './validate-env.js';

describe('validateEnv', () => {
  const env = { DATABASE_URL: 'postgresql://x' };

  it('accepts the required variables and returns them', () => {
    expect(validateEnv(env, ['DATABASE_URL'])).toBe(env);
  });

  it('names the missing variables, and treats an empty value as missing', () => {
    expect(() => validateEnv({ A: '' }, ['DATABASE_URL', 'A'])).toThrow('Missing environment variables: DATABASE_URL, A');
  });
});

describe('validateWorkerEnv', () => {
  const env = { DATABASE_URL: 'postgresql://x' };

  it('needs the bot token only when the bot is on', () => {
    expect(validateWorkerEnv(env)).toBe(env);
    expect(() => validateWorkerEnv({ ...env, TELEGRAM_BOT_ENABLED: 'true' })).toThrow('Missing environment variables: TELEGRAM_BOT_TOKEN');
  });

  it('refuses a wrong flag or time zone, like the API, because the worker writes dates too', () => {
    expect(() => validateWorkerEnv({ ...env, TELEGRAM_BOT_ENABLED: '1' })).toThrow('TELEGRAM_BOT_ENABLED must be true or false');
    expect(() => validateWorkerEnv({ ...env, TELEGRAM_TIME_ZONE: 'Almaty' })).toThrow('TELEGRAM_TIME_ZONE must be a time zone');
  });
});

describe('validateApiEnv', () => {
  const env = { DATABASE_URL: 'postgresql://x' };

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
