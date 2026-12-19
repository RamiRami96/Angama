import { testDatabaseUrl } from './test-env.js';

// Runs before every e2e test file, before the app is created,
// so PrismaService connects to the test database.
process.env.DATABASE_URL = testDatabaseUrl();
process.env.JWT_SECRET ??= 'e2e-test-secret';
process.env.THROTTLE_DISABLED = 'true';
