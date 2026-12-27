# äñgämä

Mobile app for speaking clubs and social games (Mafia, Werewolf, board games).
React Native + Expo (managed), Expo Router, NativeWind, TanStack Query, React Hook Form + Zod. The API is a Nest.js server in `server/`.

## App (client)

```bash
cd client
npm install
cp .env.example .env     # then edit if needed
npx expo start           # press i for the iOS simulator
```

Other commands: `npm test` (Jest, pure helpers and Zod schemas), `npm run typecheck`.

| Variable | Meaning |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | API base URL with the version, for example `http://localhost:3000/v1` |
| `EXPO_PUBLIC_USE_MOCKS` | `true` = API functions return in-memory mock data |
| `EXPO_PUBLIC_MOCK_AUTOLOGIN` | `true` (user) or `organizer` = start signed in, mock mode only |

Mock accounts (password `password123`): `aidar@example.com` (user, 12 clubs going) and `mira@example.com` (organizer, 12 pending requests). Type `error` in the clubs search to see the error state. Mock data resets on reload.

### Folder map (Feature-Sliced Design)

A layer imports only from layers below it, slices on one layer never import each other, and each slice exposes only `index.ts` (segments `ui/`, `model/`, `lib/`).

```
app/             Expo Router routes, thin: each file re-exports a page or layout
src/
  app/           providers, root layout, route guard, global.css
  pages/         screen layout only
  widgets/       blocks made of entities and features
  features/      one user action: form, mutation hook, schema
  entities/      data types, key factories, query hooks, helpers
  shared/        api (fetch client, endpoints, types, mocks), ui, lib, config, theme/tokens.js (colors, radii, sizes)
```

Both `app/` and `src/app/` exist because Expo Router reads routes from `app/` and FSD's top layer is `src/app/`. To change the palette, edit `src/shared/theme/tokens.js`.

Notes: toasts live in `shared/ui` so features can call `useToast()`. Offline: NetInfo feeds TanStack's `onlineManager`, screens show a "No internet connection" banner and queries fail fast. Every animation checks `useReducedMotion()`.

## Server

Run commands in `server/` (pnpm). Needs PostgreSQL, and Redis for the cache. Settings go in `server/.env`.

**Tests:** `pnpm test` (unit) and `pnpm test:e2e`. E2E needs PostgreSQL, Redis (`brew install redis`; database 15) and RabbitMQ on `localhost:5672`. It uses a separate database, your name with `_test` added (`angama_test`), and empties `User`, `Club` and `Application` before each test.

### Security
- `helmet` headers on every response.
- Rate limit: 100 requests a minute per IP, 5 a minute on login, register and the password routes. Over the limit: `429` with `Retry-After`. All servers count together in Redis, in a window that starts with the first request; if Redis is down, each server counts on its own.
- `register` and `login` return `token` (15 minutes, change with `JWT_ACCESS_TTL`) and `refreshToken` (30 days, one use). `POST /auth/refresh` gives a new pair; reusing an old refresh token closes all sessions of that user. `POST /auth/logout` ends one session. Only a SHA-256 hash is stored.

### API docs and versions
Open http://localhost:3000/docs and press **Authorize** with the `token` from login (JSON at `/docs/json`). Every route is under `/v1`; for a breaking change add `@Version('2')` and keep `/v1`. New routes need `@ApiOperation({ summary })`, `@ApiProperty` on DTOs and their responses; a test fails otherwise.

### Cache
`GET /v1/clubs` is cached in Redis for 30 s per filter set and shared by all users (`REDIS_URL`, default `redis://localhost:6379`). Only `myStatus` is read from PostgreSQL for each user. A new or deleted club, an approval, someone leaving, and a profile change or account deletion raise `clubs:version`, which is part of every key. Applying, withdrawing and declining do not, because they take no seat. Redis down = answers come from the database. Code that changes the list must call `cache.invalidate(CLUBS_CACHE)`.

### Club search
`GET /v1/clubs?search=` uses two GIN indexes: `pg_trgm` on `Club.searchText` (any part of the title, place or host name) and `tsvector` on `Club.searchVector` (English word forms in the title and description). Triggers keep `searchText` right when a club changes or a host is renamed; `searchVector` is a generated column. Text of 1 or 2 letters cannot use the trigram index, so it reads the whole table. Do not use `RETURNING *` on `Club`: it would return these columns too.

### Live requests for the host
`GET /v1/requests/stream` is a Server-Sent Events stream (Bearer header needed). A new application to your club sends `event: request` with the application as JSON; reload `GET /v1/clubs/:id/requests` for details. Try it with `curl -N -H "Authorization: Bearer <token>" http://localhost:3000/v1/requests/stream`. Events go through Redis pub/sub (channel `requests`), so a host gets them from any server instance; if Redis is down, only the host connected to the same instance gets them. The app does not use it, see Notifications.

### Email verification and password reset
| Route | What it does |
| --- | --- |
| `POST /v1/auth/verify-email` `{ token }` | Confirms the email. One use, 24 hours |
| `POST /v1/auth/resend-verification` (login) | Mails a new token |
| `POST /v1/auth/forgot-password` `{ email }` | Mails a reset token. Always `204`, so nobody learns who is registered |
| `POST /v1/auth/reset-password` `{ token, password }` | New password, logs out everywhere. One use, 1 hour |

Register mails the first token; `GET /v1/me` returns `emailVerified` (changing the email resets it). Nothing is blocked for unverified users. **Mail:** set `SMTP_URL` (for example `smtp://user:pass@smtp.example.com:587`, `smtps://...` for TLS) and optionally `MAIL_FROM` (default `Angama <no-reply@angama.local>`) to send real mail with nodemailer. Without `SMTP_URL` the mail is only written to the server log, so copy the token from there. If sending fails and RabbitMQ is off, the request still succeeds and the error is logged; with RabbitMQ the job is retried.

### Constraint errors
Do not `SELECT` to check that something is free and then write: another request can take it in between. Write, and let the constraint decide. `src/prisma/constraint.ts` maps constraint names to answers (a taken email is `409`, a deleted user with a token that still works is `401`). A constraint that is not in the list stays a `500`, because it means a bug. When you rename a constraint, change it there too.

### Delete account
`DELETE /v1/me` with `{ "password": "..." }` removes the user and, through `ON DELETE CASCADE`, their club with its requests, their own requests, notifications, push tokens and refresh tokens, then the photo in storage. It cannot be undone. A wrong password gives `403` (not `401`, which the app treats as "signed out"). In the app: Edit profile → Delete account. Mails already waiting in the outbox are still sent, and then removed after 7 days.

### Health and avatars
No token, no `/v1`, no rate limit:
- `GET /live`: the process runs. Docker uses it to decide if a container is healthy. It does not ask PostgreSQL, so a database outage does not restart every server.
- `GET /ready` (also `/health`): PostgreSQL answers `SELECT 1` and the server is not shutting down. For a load balancer that polls. Redis is not checked.

`POST /v1/me/avatar` stores the picture as `avatars/<uuid>.<ext>` and saves its address in `User.avatarUrl`. **Without `S3_BUCKET` files go to `server/uploads/` and are served at `PUBLIC_URL/uploads/...`** (default `http://localhost:3000`): fine for development, but other servers cannot see them. So with `NODE_ENV=production` the API does not start without `S3_BUCKET` and `S3_PUBLIC_URL`, unless `SHARED_UPLOADS=true` says that all servers use one folder. For S3, R2 or MinIO set:

| Variable | Meaning |
| --- | --- |
| `S3_BUCKET`, `S3_PUBLIC_URL` | Bucket and the public address of its files, no trailing slash (the bucket or a CDN must allow public reads) |
| `AWS_ENDPOINT_URL` | Provider endpoint (R2, MinIO). Leave out for AWS |
| `AWS_REGION` | `auto` for R2, your region for AWS |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Keys that may write to the bucket |

The previous avatar file is deleted after a new upload (a failed delete is ignored).

### Metrics and load test
`GET /metrics` (Prometheus text, no token) has `http_request_duration_seconds` (method, route pattern, status), `cache_lookups_total`, `outbox_oldest_unpublished_seconds` (age of the oldest mail or push the worker has not published; 0 when none wait) and Node defaults. **Do not expose it to the internet.**

```bash
brew install prometheus grafana k6
prometheus --config.file=monitoring/prometheus.yml
grafana cli --homepath /opt/homebrew/opt/grafana/share/grafana plugins install prometheus   # once
ANGAMA_DASHBOARDS=$PWD/monitoring/grafana/dashboards GF_PATHS_PROVISIONING=$PWD/monitoring/grafana/provisioning GF_SERVER_HTTP_PORT=3001 \
  grafana server --homepath /opt/homebrew/opt/grafana/share/grafana --config /opt/homebrew/etc/grafana/grafana.ini
```
Open http://localhost:3001 (`admin`/`admin`), dashboard **Angama API**. Load test, against a test database only (it creates data): `DATABASE_URL=postgresql://.../angama_test THROTTLE_DISABLED=true pnpm start:prod`, then `k6 run load/clubs.js` (20 users, 45 s; fails above 1% errors or p95 300 ms).

### Database connections and timeouts
Each process (every API server and every worker) has its own pool, set in `src/prisma/prisma.service.ts`. When a limit is reached the answer is `503` with `Retry-After`, and the error is logged.

| Limit | Value | Stops |
| --- | --- | --- |
| `DB_POOL_MAX` | 10 | One process taking all connections |
| wait for a connection | 3 s (2 s for a transaction, Prisma's `maxWait`) | Requests piling up when the pool is full |
| `DB_STATEMENT_TIMEOUT_MS` | 5000 | Slow queries. The nightly cleanup sets its own, 5 minutes |
| `lock_timeout` | 3 s | Waiting for a row that someone else holds |
| `idle_in_transaction_session_timeout` | 10 s | A forgotten transaction that keeps its locks |

- **Pool size:** (servers + workers) × `DB_POOL_MAX` must stay below PostgreSQL's `max_connections` (100 by default), with some left for migrations and `psql`. During a deploy old and new servers run together, so count both.
- **In a `$transaction` use only `tx`.** `this.prisma` there takes a second connection, and a full pool then waits for itself.
- **PgBouncer** is needed only when the processes together want too many connections: `DB_ADDRESS=pgbouncer:6432 docker compose --profile pgbouncer up`. All clients then share 20 real connections. It does not pass on the start settings above, so `pgbouncer/pgbouncer.ini` sets them again: change both together. Migrations connect to PostgreSQL directly. Measured with 200 clients at once: without it `too many clients already`, with it no errors.
- `db_connections` shows the connections PostgreSQL has and allows, and the alert `TooManyConnections` fires above 80%.
- `GET /metrics` shows `db_pool_connections` of the API server (`total`, `idle`, `waiting`), and the alert `DatabasePoolFull` fires when requests keep waiting.

### PostgreSQL settings and slow queries
- `postgres/postgresql.conf` is for a server with 4 GB of memory; Docker uses it. With more memory, raise `shared_buffers` (25%) and `effective_cache_size` (75%).
- `psql "$DATABASE_URL" -f postgres/slow-queries.sql` lists the queries that cost the most in total. It needs `pg_stat_statements` in `shared_preload_libraries` (then a restart) and `CREATE EXTENSION pg_stat_statements` as a superuser. Docker does both for a new volume; in an old one, create the extension by hand.
- **Measured** with 100,000 clubs and 1,000,000 applications, 400 actions a second: PostgreSQL used about 10% of one core and the API over 80%. So add API servers first. At this size the new settings and PgBouncer made no clear difference in speed.
- **Known slow case:** a search that finds nothing takes about 50 ms. PostgreSQL expects to fill the page quickly by reading clubs by date, and reads them all.

### Read replica
Off until `DATABASE_REPLICA_URL` is set. The replica copies every change from the primary a moment later and only answers reads. The club list and the notifications use it, everything else goes to the primary. `src/prisma/read.service.ts` sends these two to the primary as well when:
- the club list, or the read marks of this user, changed in the last 5 s. So nobody misses their own change, and no old list gets into the shared cache;
- the replica is 2 s late or down (checked every second), or breaks the query off.

**Start in Docker:** `DATABASE_REPLICA_URL=postgresql://angama:angama@db-replica:5432/angama docker compose --profile replica up`. The `db` volume must be new, because `postgres/init-replication.sh` runs only then.

**When you stop using it,** drop its slot on the primary, or the primary keeps WAL for it: `SELECT pg_drop_replication_slot('replica1')`.

**Failover by hand:** make sure the old primary is stopped, run `pg_ctl promote` on the replica, point `DATABASE_URL` at it, clear `DATABASE_REPLICA_URL` and restart the servers and workers. The last writes before a crash can be lost. A replica is not a backup: a wrong `DELETE` is copied too.

### Notification partitions
`Notification` is split by month of `createdAt`. Old months are removed with `DROP TABLE`: 13 ms for 225,000 rows, against 1,074 ms with `DELETE`, and no dead rows.
- The nightly cleanup calls `notification_partitions()`: it creates this month and the next two, and drops a month when all of it is older than 90 days. So a notification lives 90 to about 120 days.
- `Notification_legacy` is the table from before the split. `Notification_default` takes rows whose month has no partition, for example when no worker runs; the function moves them when it creates that month.
- The primary key is `(id, createdAt)`, because a partitioned table needs the partition column in it. It does not make reads faster here: they go by `userId` and look into every partition.

### Dead rows and VACUUM
`UPDATE` and `DELETE` leave the old row version in the table. Autovacuum removes it, but only when no open transaction could still see it.
- **Long transactions are the main danger.** Measured with 300,000 published outbox rows: with one old transaction open, `VACUUM` removed nothing, and looking for new rows read 4,526 pages instead of 1. The alert `LongTransaction` fires after 5 minutes (`db_oldest_transaction_seconds`).
- **`Outbox`** starts autovacuum at 1,000 rows + 1% dead instead of 50 rows + 20%, because every row in it is updated and deleted.
- `db_dead_rows` shows the dead rows of each table. `VACUUM` lets PostgreSQL use their space again but rarely makes the file smaller. `VACUUM FULL` does, and blocks the table while it works.
- The metrics see other database users' transactions only if the app's role has `pg_read_all_stats`.

### Migrations without downtime
Old servers keep running while `prisma migrate deploy` works, so a migration must not break them or lock a table for long.
- **Expand, switch, contract:** add the new column, fill it, move the code to it, and drop the old one in a **later** deploy. The `applied_at_*` migrations are an example. They replaced `Application.createdAt` with `appliedAt`; in production the last one, `applied_at_contract`, would wait for a later deploy.
- **Locks:** start with `SET LOCAL lock_timeout = '5s'`. Add a `CHECK` or foreign key as `NOT VALID`, and `VALIDATE` it in the next file.
- **`CREATE INDEX CONCURRENTLY`** and a `DO` block with `COMMIT` must be the only statement in their file.
- **If one fails,** fix the cause, run `prisma migrate resolve --rolled-back <name>`, then deploy again. A failed `CONCURRENTLY` leaves an invalid index: drop it first.
- **Time:** use `TIMESTAMPTZ` for new columns (`@db.Timestamptz(3)`). The app's sessions run in UTC, so `CURRENT_TIMESTAMP` is right in the old `TIMESTAMP` columns too.

### Docker
`docker compose up --build` starts: `db` (PostgreSQL 17, volume `pgdata`, not published), `redis`, `rabbitmq`, `migrate` (runs `prisma migrate deploy` once), `nginx` (port 3000), 3 × `server` (no port, avatars in the shared `uploads` volume), `worker` (see below, no port) and `prometheus` (port 9090, finds every server through Docker's DNS). `docker compose down` keeps data, add `-v` to delete it. `server/.env` is passed in and needs `JWT_SECRET`; its `DATABASE_URL`, `REDIS_URL`, `RABBITMQ_URL` and `PORT` are overridden. The compose password `angama` is for development only. **Not run with a real Docker yet**: only the steps (install with the Dockerfile's pnpm and the lockfile, `prisma generate`, build, migrate, start) were run on the host.

### Several API servers
nginx shares the requests between the servers. If one is down, it tries the next, and never repeats a `POST` that a server already got. In Docker: `docker compose up --build --scale server=5`. Without Docker:

```bash
brew install nginx
pnpm build
for port in 3011 3012 3013; do PORT=$port TRUST_PROXY=1 pnpm start:prod & done
nginx -p . -c nginx/local.conf     # http://localhost:3000
```
- **Nothing may live in one server's memory or on its disk:** rate limits, the cache and live events are in Redis, avatars in S3 or a shared folder, sessions in the token and PostgreSQL.
- **Measured:** 3 servers, 340 requests a second (`GET` only); one stopped with `SIGTERM` and one with `SIGKILL`: 0 of 8,280 requests failed.
- **Passwords** are hashed by native `bcrypt` on other threads, so a login does not stop the other requests of its server.
- **`/metrics`** answers `404` through nginx. Prometheus must list the servers themselves.
- **`SHUTDOWN_DELAY_MS`** (default 0): how long `/ready` fails before the port closes. nginx does not need it. A load balancer that polls does; then give the container more than this + 8 s to stop.
- Before you add servers, check **Pool size** under Database connections.

### Background jobs
A second process, the **worker** (`pnpm build`, then `pnpm start:prod` and `pnpm start:worker`), sends the mails. RabbitMQ is optional: without `RABBITMQ_URL` mails are sent directly and no worker is needed. With it (`brew install rabbitmq`, `RABBITMQ_URL=amqp://localhost:5672`), mails wait in the outbox until a worker runs.

```
API, one transaction: user/token + a row in "Outbox"        (the API never talks to RabbitMQ)
worker relay (every second): publish the rows, mark them published
worker consumer: queue "mail" → skip ids in "ProcessedMessage" → MailService.deliver (SMTP)
   it threw → "mail.retry.1" (10 s) or "mail.retry.2" (30 s), back to "mail" → after 3 attempts "mail.dead"
```

- **Outbox:** no user without its mail row, no request or answer without its push row, and RabbitMQ down only delays them.
- **Deadlocks:** a transaction locks the club before its requests. `retryOnConflict` runs it again (3 attempts) if PostgreSQL still stops it with a deadlock.
- **Retry:** 3 attempts with a growing delay (`QUEUE_RETRY_DELAY_MS`, default 10 s, then 30 s), then `mail.dead` to inspect. RabbitMQ keeps the delay of an existing queue: after changing it, delete the empty `*.retry.*` queues, or the worker does not start.
- **Idempotency:** finished message ids are saved, repeats skipped. A crash between sending and saving can still send one mail twice.
- **Dead letters:** `mail.dead` and `push.dead` keep failed messages. Fix the cause, then `pnpm replay mail` (or `push`; needs `pnpm build` and `RABBITMQ_URL`) moves them back for new attempts. In Docker: `docker compose exec worker node scripts/replay-dead.mjs mail`. Prometheus alert `DeadLetters` fires when one is not empty.
- **Reconnect:** the worker reconnects every 3 s after a dropped connection.
- **Scaling:** run more workers (`docker compose up --scale worker=3`). A worker takes at most 10 jobs from a queue at a time, so the others get work too.
- **Cleanup:** daily at 03:00 (the worker's time zone): expired refresh and email tokens, outbox and processed rows older than 7 days, and the partitions of old notifications.

### Notifications
A new request notifies the host; approve or decline notifies the guest (saved in the same SQL statement as the change). `GET /v1/me/notifications` returns the latest 50 and the unread count; `POST /v1/me/notifications/read` marks all read. The app shows them on a Notifications screen (row on the Profile tab) and polls every 15 s, since React Native has no `EventSource`. 

**Push to a locked phone:** the app asks permission after sign-in and sends its Expo token to `POST /v1/me/push-token` (table `PushToken`; a token belongs to one user, a shared phone moves to whoever signed in last). A new request and an approve or decline also send a push through the same outbox and worker as mails (the `push` queue), or directly when `RABBITMQ_URL` is not set. Settings: `EXPO_ACCESS_TOKEN` (optional) and `EXPO_PUSH_URL` (for tests). Tokens Expo reports as `DeviceNotRegistered` are deleted. It needs a real device and an EAS `projectId` in `app.json` (`extra.eas.projectId`), so it was not tried on a phone. On logout the app calls `DELETE /v1/me/push-token/:token`, so the next person on the phone does not get your pushes.

### Tracing, errors and alerts
All off until set, and they need `--import ./dist/instrument.js` (`pnpm start:prod`, `pnpm start:worker` and the Dockerfile have it, `pnpm start:dev` does not).
- Trace linking: the outbox row stores the request's `traceparent`, so a worker's `send mail` or `send push` span joins the trace of the request that caused it.
- `OTEL_EXPORTER_OTLP_ENDPOINT` (for example `http://localhost:4318`) sends spans for HTTP, routes and SQL to any OTLP collector; `OTEL_TRACES_EXPORTER=console` prints them; `OTEL_SERVICE_NAME` names the process.
- `SENTRY_DSN` sends every 500 error, with stack and `requestId`, to Sentry.
- `monitoring/alerts.yml`: server down, over 5% errors, p95 over 1 s, the outbox stuck for 5 minutes (worker or RabbitMQ is down), messages waiting in a `.dead` queue (needs RabbitMQ's `rabbitmq_prometheus` plugin on port 15692: `rabbitmq-plugins enable rabbitmq_prometheus`; it is on in the Docker image and compose publishes the port). They show on Prometheus's Alerts page; Slack or email needs Alertmanager.

### Production settings
| Setting | Meaning |
| --- | --- |
| `DATABASE_URL`, `JWT_SECRET` | Required; the server names the missing ones and does not start |
| `CORS_ORIGINS` | Comma-separated web origins allowed in a browser. Not set = no CORS headers (the mobile app does not need them) |
| `S3_BUCKET`, `S3_PUBLIC_URL` | Required for the API when `NODE_ENV=production`, or set `SHARED_UPLOADS=true` (see Health and avatars) |
| `TRUST_PROXY` | Number of proxies in front of the server (`1` behind one load balancer). Without it **all users share one rate limit** |

On `SIGTERM` or `SIGINT` the server closes live streams, waits up to 8 s for running requests, closes PostgreSQL, Redis and RabbitMQ, and exits (`docker compose` waits 10 s). There is no roles guard on purpose: every permission is "you own this" and there is no admin role.
