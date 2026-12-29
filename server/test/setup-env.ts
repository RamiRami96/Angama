import { testDatabaseUrl } from './test-env.js';

// Runs before every e2e test file, before the app is created,
// so PrismaService connects to the test database.
process.env.DATABASE_URL = testDatabaseUrl();
process.env.REDIS_URL = 'redis://localhost:6379/15';
process.env.JWT_SECRET ??= 'e2e-test-secret';
process.env.THROTTLE_DISABLED = 'true';
delete process.env.DATABASE_REPLICA_URL; // the replica of your dev database
process.env.TELEGRAM_BOT_ENABLED = 'false'; // a bot in your .env must not answer from a test
