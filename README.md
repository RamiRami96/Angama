# äñgämä

Mobile app for speaking clubs and social games (Mafia, Werewolf, board games).

- **`client/`**: React Native, Expo, NativeWind, TanStack Query. Feature-Sliced Design.
- **`server/`**: Nest.js, PostgreSQL (Prisma), Redis, RabbitMQ (optional).

## Server

Needs Node 24, pnpm, PostgreSQL and Redis. Create `server/.env`:

```bash
DATABASE_URL="postgresql://user:password@localhost:5432/angama?schema=public"
JWT_SECRET="any long random text"
```

```bash
cd server
pnpm install
pnpm exec prisma generate --config prisma7.config.ts
pnpm exec prisma migrate deploy --config prisma7.config.ts
pnpm start:dev
```

API docs: http://localhost:3000/docs

Or start everything in Docker (needs `JWT_SECRET` in `server/.env`): `docker compose up --build`

### Optional settings

| Variable | Meaning |
| --- | --- |
| `REDIS_URL` | Default `redis://localhost:6379` |
| `RABBITMQ_URL` | Send mails and pushes through a queue. Also run `pnpm build` and `pnpm start:worker` |
| `SMTP_URL` | Mail server. Without it, mails are only written to the log |
| `S3_BUCKET`, `S3_PUBLIC_URL` | Avatar storage. In production, required unless `SHARED_UPLOADS=true` |
| `TRUST_PROXY` | Number of proxies in front of the server. Without it, all users behind a proxy share one rate limit |
| `CORS_ORIGINS` | Web origins that may call the API, separated by commas |
| `SENTRY_DSN` | Send server errors to Sentry |
| `TELEGRAM_BOT_ENABLED` | `true` turns the Telegram bot on. Off by default. See [local development](docs/telegram/local-development.md) and the [runbook](docs/telegram/runbook.md) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Required when the bot is on |
| `TELEGRAM_TIME_ZONE` | The bot shows all dates in this zone. Default `Asia/Almaty` |
| `METRICS_PORT` | The worker serves its own `/metrics` on this port. Off by default |

Do not expose `/metrics` or `METRICS_PORT` to the internet.

## Client

```bash
cd client
npm install
cp .env.example .env
npx expo start      # press i for the iOS simulator
```

To run without the server, set `EXPO_PUBLIC_USE_MOCKS=true` in `client/.env` and log in as `aidar@example.com` or `mira@example.com` (organizer), password `password123`.

## Tests

```bash
(cd client && npm test && npm run typecheck)
(cd server && pnpm test && pnpm lint)
(cd server && pnpm test:e2e)      # needs PostgreSQL, Redis and RabbitMQ; uses a separate database, angama_test
```
