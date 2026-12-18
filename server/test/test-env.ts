import 'dotenv/config';

// The e2e tests never touch your dev database: they use the same server
// with "_test" added to the database name (angama -> angama_test).
export function testDatabaseUrl(): string {
  const base = process.env.DATABASE_URL;

  if (!base) throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.');

  const url = new URL(base);
  const name = url.pathname.slice(1);

  if (!name.endsWith('_test')) url.pathname = `/${name}_test`;

  return url.toString();
}
