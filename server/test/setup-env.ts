import { testDatabaseUrl } from './test-env.js';

process.env.DATABASE_URL = testDatabaseUrl();
process.env.REDIS_URL = 'redis://localhost:6379/15';
process.env.THROTTLE_DISABLED = 'true';
delete process.env.DATABASE_REPLICA_URL;
process.env.TELEGRAM_BOT_ENABLED = 'false';
