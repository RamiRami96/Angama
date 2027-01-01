<div align="center">

# 🎲 äñgämä

**A Telegram bot for speaking clubs and social games.**

Press Start, find a club, and ask the host for a seat.

![Telegram](https://img.shields.io/badge/Telegram-Bot-26A5E4?logo=telegram&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-8-FF4438?logo=redis&logoColor=white)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-4-FF6600?logo=rabbitmq&logoColor=white)
![Node](https://img.shields.io/badge/Node-24-339933?logo=nodedotjs&logoColor=white)

</div>

---

## ✨ Features

- 🔎 **Find a club.** Combine filters (this week, online, English, free seats, type, interests) with a text search.
- 🎤 **Host a club.** The bot asks one question at a time. Edit or close the club later, one club per host.
- 🙋 **Apply with a message.** The host approves or declines right in the chat.
- ⏰ **Reminders.** A message 2 hours before the start, and news when a club changes or a member leaves.
- 🔗 **Share.** A link that opens the club in the bot.
- 🔐 **Privacy.** `/privacy` shows what is saved, and anybody can delete their account in the bot.

## 🧰 Technologies

| Layer | Stack |
| --- | --- |
| 🤖 **Bot** | grammY, Telegram webhook |
| ⚙️ **Server** | Nest.js 12 with CQRS, TypeScript, class-validator |
| 🗄️ **Database** | PostgreSQL 17 with Prisma 7, full-text and trigram search |
| ⚡ **Cache and state** | Redis: conversations, locks, rate limits, club lists |
| 📬 **Messages** | RabbitMQ with a transactional outbox and a separate worker |
| 📈 **Observability** | Prometheus, Grafana, Alertmanager, OpenTelemetry traces, Sentry |
| 🚢 **Hosting** | Docker Compose, Caddy (HTTPS), nginx, daily backups |
| 🧹 **Tooling** | Vitest, Supertest, oxlint, Prettier |

## 🏗️ Architecture

One codebase, two processes. The **server** answers people, and the **worker** sends messages that nobody is waiting for.

```
┌──────────┐ webhook ┌───────────────┐       ┌───────────────────┐
│ Telegram │ ──────▶ │ Caddy ▶ nginx │ ────▶ │ Server x3         │ ◀──▶ Redis
└──────────┘         └───────────────┘       │ bot, clubs, rules │
     ▲                                       └───────────────────┘
     │                                                 │ data and outbox,
     │                                                 │ one transaction
     │                                                 ▼
┌──────────┐         ┌───────────────┐       ┌───────────────────┐
│ Worker   │ ◀────── │ RabbitMQ      │       │ PostgreSQL        │
│ sends    │         │ retries, dead │       │ clubs, requests,  │
│ messages │ ──────▶ │ letters       │       │ outbox            │
└──────────┘ publish └───────────────┘       └───────────────────┘
     ▲                                                 │
     └─────────────── reads the outbox ────────────────┘
```

```
Angama/
├── docs/telegram/   guides for development, deploy and operations
└── server/
    ├── src/         the code, see below
    ├── test/        end-to-end tests with a fake Telegram
    ├── prisma/      schema and migrations
    ├── scripts/     webhook, sample clubs, replay of failed messages
    ├── monitoring/  Prometheus, Alertmanager, Grafana
    └── docker-compose.yml
```

```
server/src/
├── main.ts         starts the server
├── worker.ts       starts the worker
├── telegram/       webhook, conversations, buttons, texts, reminders
├── clubs/          create, edit, delete, search
├── applications/   apply, withdraw, review, leave, remove a member
├── me/             profile and account
├── outbox/         saves messages with the data, then passes them on
├── queue/          RabbitMQ, retries, dead letters
├── cache/          Redis cache, locks, counters
├── prisma/         database access, read replica
├── jobs/           nightly cleanup
├── metrics/        Prometheus metrics
├── config/         checks the settings at the start
└── common/         errors, request logs, paging, shutdown
```

### Data model

A `User` hosts at most one `Club` and has many `Application`s, one per club, which are `pending`, `approved` or `declined`. Users and clubs share the same list of `Interest`s. `Outbox` holds messages to send, and `ProcessedMessage` remembers the ones already handled. Deleting a user deletes their club and applications.

## 🧠 How it works

**Updates.** Telegram sends each update to the webhook with a secret header. A Redis lock handles one update per chat at a time, and finished updates are remembered for 48 hours, so a repeated one is skipped. If something fails, Telegram sends the update again.

**Conversations.** Unfinished questions live in Redis for one hour, so any of the servers can continue the chat.

**Seats.** Approving locks the club row and counts the seats in the same transaction, so two quick approvals cannot overbook a club.

**Messages.**
1. The message is saved to `Outbox` in the same transaction as the change, so neither exists without the other.
2. The worker moves it to RabbitMQ and sends it at a pace that Telegram accepts.
3. It is tried 3 times, then waits in the queue `telegram.dead` until you replay it.

Without RabbitMQ the server sends messages itself: no second try and no reminders.

**Search.** Trigram search finds any part of a club's name, place or host in any language. Full-text search also reads the description and knows English word forms. Lists are cached for 30 seconds and refreshed when a club changes.

**Protection.** 60 updates a minute per person, and a secret checked in constant time. With Caddy, only the webhook and `/ready` can be reached from outside.

## 🔌 Endpoints

| | Route | For |
| --- | --- | --- |
| 🤖 | `POST /telegram/webhook` | Telegram, needs the secret header |
| 🩺 | `GET /live`, `GET /ready` | Health checks, `/ready` also asks the database |
| 📈 | `GET /metrics` | Prometheus. Keep it off the internet |

## 🚀 Run it

You need Node 24, pnpm, PostgreSQL and Redis. Put this in `server/.env`:

```bash
DATABASE_URL="postgresql://user:password@localhost:5432/angama?schema=public"
```

```bash
cd server
pnpm install
pnpm exec prisma generate --config prisma7.config.ts
pnpm exec prisma migrate deploy --config prisma7.config.ts
pnpm start:dev                  # server on :3000
```

The bot is off until you add a token. To talk to it from your computer, without a public address, follow [local development](docs/telegram/local-development.md).

### 🐳 With Docker

```bash
cd server
touch .env                      # must exist, may be empty
docker compose up --build
```

| Address | What |
| --- | --- |
| <http://localhost:3000/ready> | Server |
| <http://localhost:3001> | Grafana |
| <http://localhost:9090> | Prometheus |

### ⚙️ Configuration

Set these in `server/.env`. Only `DATABASE_URL` is always required, and Docker sets it for you, together with the Redis and RabbitMQ addresses.

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `TELEGRAM_BOT_ENABLED` | `true` turns the bot on |
| `TELEGRAM_BOT_TOKEN` | From [@BotFather](https://t.me/BotFather), required when the bot is on |
| `TELEGRAM_WEBHOOK_SECRET` | From `openssl rand -hex 32`, required when the bot is on |
| `TELEGRAM_TIME_ZONE` | Time zone of all dates, default `Asia/Almaty` |
| `TELEGRAM_CONTACT` | Shown to everybody in `/privacy` |
| `REDIS_URL` | Default `redis://localhost:6379` |
| `RABBITMQ_URL` | Sends messages through the worker |
| `SENTRY_DSN` | Sends errors to Sentry |
| `METRICS_PORT` | Metrics of the worker. Keep it off the internet |
| `DOMAIN`, `COMPOSE_PROFILES=https` | Docker: HTTPS for this domain, without `https://` |
| `TELEGRAM_ALERT_CHAT_ID` | Docker: [alerts](docs/telegram/runbook.md#alerts) go to this chat |

Optional: `PORT`, `DATABASE_REPLICA_URL`, `DB_POOL_MAX`, `OTEL_EXPORTER_OTLP_ENDPOINT`.

### 🧪 Scripts

Run them in `server/`.

| Command | Does |
| --- | --- |
| `pnpm start:dev` | Server in watch mode |
| `pnpm build && pnpm start:worker` | Worker, needs `RABBITMQ_URL` to send messages |
| `pnpm telegram poll` | Fetches updates from Telegram to your computer |
| `pnpm sample-clubs` | Adds 25 sample clubs, `--remove` deletes them |
| `pnpm replay telegram` | Sends failed messages again |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | End-to-end tests in a separate `<database>_test` database. Needs PostgreSQL, Redis and RabbitMQ |
| `pnpm lint` | oxlint |

## 📦 Deploying

You need a server with 4 GB of memory, a domain and Docker. The [deploy guide](docs/telegram/deploy.md) covers every step, from the domain to testing a backup.

| Guide | For |
| --- | --- |
| [Local development](docs/telegram/local-development.md) | Running the bot on your computer |
| [Put it on a server](docs/telegram/deploy.md) | The first deploy |
| [Runbook](docs/telegram/runbook.md) | Alerts, backups, rolling back, changing the token |
| [Launch checklist](docs/telegram/launch.md) | What to check before people use it |
