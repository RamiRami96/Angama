export function validateEnv(env: Record<string, unknown>, required = ['DATABASE_URL']) {
    const missing = required.filter((name) => !env[name]);

    if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);

    return env;
}

function isTimeZone(zone: string) {
    try {
        return Boolean(new Intl.DateTimeFormat('en', { timeZone: zone }));
    } catch {
        return false;
    }
}

export function validateWorkerEnv(env: Record<string, unknown>) {
    return validateEnv(env, ['DATABASE_URL', ...(env.TELEGRAM_BOT_ENABLED === 'true' ? ['TELEGRAM_BOT_TOKEN'] : [])]);
}

export function validateApiEnv(env: Record<string, unknown>) {
    const botEnabled = env.TELEGRAM_BOT_ENABLED === 'true';

    validateEnv(env, [
        'DATABASE_URL',
        ...(botEnabled ? ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_SECRET'] : []),
    ]);

    if (!['true', 'false', '', undefined].includes(env.TELEGRAM_BOT_ENABLED as string | undefined)) {
        throw new Error('TELEGRAM_BOT_ENABLED must be true or false');
    }

    // Telegram allows 1 to 256 of these characters. 16 is our minimum, so that nobody can guess it.
    if (botEnabled && !/^[\w-]{16,256}$/.test(env.TELEGRAM_WEBHOOK_SECRET as string)) {
        throw new Error('TELEGRAM_WEBHOOK_SECRET must be 16 to 256 letters, digits, _ or -');
    }

    if (env.TELEGRAM_TIME_ZONE && !isTimeZone(env.TELEGRAM_TIME_ZONE as string)) {
        throw new Error('TELEGRAM_TIME_ZONE must be a time zone, such as Asia/Almaty');
    }

    return env;
}
