# äñgämä

Telegram bot for speaking clubs and social games (Mafia, Werewolf, board games).

- **`server/`**: Nest.js, grammY, PostgreSQL (Prisma), Redis, RabbitMQ (optional).
- **`docs/telegram/`**: [local development](docs/telegram/local-development.md), [put it on a server](docs/telegram/deploy.md), [runbook](docs/telegram/runbook.md) and [launch checklist](docs/telegram/launch.md).

## Server

Needs Node 24, pnpm, PostgreSQL and Redis. Create `server/.env`:

```bash
DATABASE_URL="postgresql://user:password@localhost:5432/angama?schema=public"
```

```bash
cd server
pnpm install
pnpm exec prisma generate --config prisma7.config.ts
pnpm exec prisma migrate deploy --config prisma7.config.ts
pnpm start:dev
```

To talk to the bot on your computer, follow [local development](docs/telegram/local-development.md).

Or start everything in Docker (needs the file `server/.env`, it may be empty): `docker compose up --build`. It answers on `http://localhost:3000`, only on this computer. For a live bot, [put it on a server](docs/telegram/deploy.md)

### Optional settings

| Variable | Meaning |
| --- | --- |
| `REDIS_URL` | Default `redis://localhost:6379` |
| `RABBITMQ_URL` | Send bot messages through a queue, and try again when one fails. Also run `pnpm build` and `pnpm start:worker` |
| `SENTRY_DSN` | Send errors of the server and failed jobs of the worker to Sentry |
| `TELEGRAM_BOT_ENABLED` | `true` turns the Telegram bot on. Off by default. See [local development](docs/telegram/local-development.md) and the [runbook](docs/telegram/runbook.md) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Required when the bot is on |
| `TELEGRAM_TIME_ZONE` | The bot shows all dates in this zone. Default `Asia/Almaty` |
| `TELEGRAM_CONTACT` | Whom to ask about privacy, such as `@username` or an email address. Everybody can see it in `/privacy`. Left out if not set |
| `TELEGRAM_ALERT_CHAT_ID` | Only in Docker: the bot sends alerts to this chat, see the [runbook](docs/telegram/runbook.md#alerts). Off by default |
| `DOMAIN`, `COMPOSE_PROFILES=https` | Only in Docker: HTTPS for this domain |
| `METRICS_PORT` | The worker serves its own `/metrics` on this port. Off by default |

Do not expose `/metrics` or `METRICS_PORT` to the internet.

## Tests

```bash
(cd server && pnpm test && pnpm lint)
(cd server && pnpm test:e2e)      # needs PostgreSQL, Redis and RabbitMQ; uses a separate database, angama_test
```
