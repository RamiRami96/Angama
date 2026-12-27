export function validateEnv(env: Record<string, unknown>, required = ['DATABASE_URL', 'JWT_SECRET']) {
    const missing = required.filter((name) => !env[name]);

    if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);

    return env;
}

// Avatars on a server's own disk are invisible to the other servers.
export function validateApiEnv(env: Record<string, unknown>) {
    const needsBucket = env.NODE_ENV === 'production' && env.SHARED_UPLOADS !== 'true';

    return validateEnv(env, ['DATABASE_URL', 'JWT_SECRET', ...(needsBucket ? ['S3_BUCKET', 'S3_PUBLIC_URL'] : [])]);
}
