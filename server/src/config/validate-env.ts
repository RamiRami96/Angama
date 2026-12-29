export function validateEnv(env: Record<string, unknown>, required = ['DATABASE_URL', 'JWT_SECRET']) {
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
    return validateEnv(env, ['DATABASE_URL', 'JWT_SECRET', ...(env.TELEGRAM_BOT_ENABLED === 'true' ? ['TELEGRAM_BOT_TOKEN'] : [])]);
}

// Avatars on a server's own disk are invisible to the other servers.
export function validateApiEnv(env: Record<string, unknown>) {
    const needsBucket = env.NODE_ENV === 'production' && env.SHARED_UPLOADS !== 'true';

    const botEnabled = env.TELEGRAM_BOT_ENABLED === 'true';

    validateEnv(env, [
        'DATABASE_URL',
        'JWT_SECRET',
        ...(needsBucket ? ['S3_BUCKET', 'S3_PUBLIC_URL'] : []),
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
