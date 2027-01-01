# äñgämä

Telegram bot for speaking clubs and social games. NestJS, grammY, PostgreSQL (Prisma), Redis, RabbitMQ (optional).

Docs: [local development](docs/telegram/local-development.md), [put it on a server](docs/telegram/deploy.md), [runbook](docs/telegram/runbook.md), [launch checklist](docs/telegram/launch.md).

## Run

Needs Node 24, pnpm, PostgreSQL and Redis. Put `DATABASE_URL="postgresql://user:password@localhost:5432/angama?schema=public"` in `server/.env`, then:

```bash
cd server
pnpm install
pnpm exec prisma generate --config prisma7.config.ts
pnpm exec prisma migrate deploy --config prisma7.config.ts
pnpm start:dev
pnpm test && pnpm lint
pnpm test:e2e   # also needs RabbitMQ, uses the database angama_test
```

Or with Docker, on `http://localhost:3000`: `docker compose up --build`. `server/.env` must exist, but may be empty.

## Settings in `server/.env`

| Variable | Meaning |
| --- | --- |
| `TELEGRAM_BOT_ENABLED` | `true` turns the bot on |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | For the bot: from @BotFather, and from `openssl rand -hex 32` |
| `TELEGRAM_TIME_ZONE` | Default `Asia/Almaty` |
| `TELEGRAM_CONTACT` | Shown to everybody in `/privacy` |
| `REDIS_URL` | Default `redis://localhost:6379` |
| `RABBITMQ_URL` | Sends messages through a queue, needs `pnpm build` and `pnpm start:worker` |
| `SENTRY_DSN` | Sends errors to Sentry |
| `METRICS_PORT` | Metrics of the worker. Keep it and `/metrics` off the internet |
| `DOMAIN`, `COMPOSE_PROFILES=https` | Docker: HTTPS for this domain, without `https://` |
| `TELEGRAM_ALERT_CHAT_ID` | Docker: [alerts](docs/telegram/runbook.md#alerts) go to this chat |
