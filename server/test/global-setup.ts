import { execFileSync } from 'node:child_process';
import { testDatabaseUrl } from './test-env.js';

// Runs once before all e2e tests: creates the test database if it is missing
// and applies every migration to it.
export default function setup() {
  try {
    execFileSync('node_modules/.bin/prisma', ['migrate', 'deploy', '--config', 'prisma7.config.ts'], {
      env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
      stdio: 'pipe',
    });
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: Buffer; stderr?: Buffer };
    console.error(String(stdout ?? ''), String(stderr ?? ''));
    throw new Error('Could not prepare the test database (is PostgreSQL running?)');
  }
}
