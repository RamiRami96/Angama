export function validateEnv(env: Record<string, unknown>) {
    const missing = ['DATABASE_URL', 'JWT_SECRET'].filter((name) => !env[name]);

    if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);

    return env;
}
