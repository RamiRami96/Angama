# äñgämä

Mobile app for speaking clubs and social games (Mafia, Werewolf, board games).
React Native + Expo (managed), Expo Router, NativeWind, TanStack Query, React Hook Form + Zod.

## Setup

```bash
cd client
npm install
cp .env.example .env     # then edit if needed
npx expo start           # press i for the iOS simulator
```

Other commands: `npm test` (Jest), `npm run typecheck` (tsc).

## Environment variables

| Variable | Meaning |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | Base URL of the Nest.js API with the version, for example `http://localhost:3000/v1` |
| `EXPO_PUBLIC_USE_MOCKS` | `true` = every API function returns in-memory mock data after a short delay |
| `EXPO_PUBLIC_MOCK_AUTOLOGIN` | `true` = in mock mode, start signed in as the demo user |

Mock mode demo accounts (password `password123`):

| Account | Role |
| --- | --- |
| `aidar@example.com` | user: going to 12 clubs, 1 pending and 1 declined application |
| `mira@example.com` | organizer: hosts one club with 12 pending requests |

Set `EXPO_PUBLIC_MOCK_AUTOLOGIN=true` (user) or `organizer` to start already signed in (mock mode only).
Type `error` in the clubs search to see the error state. A new sign-up starts with an empty profile.
Mock data lives in memory, so it resets when the app reloads.

## Folder map (Feature-Sliced Design)

A layer imports only from layers below it. Slices on one layer never import each other.
Each slice exposes only `index.ts`. Segments: `ui/`, `model/` (hooks, Zod schemas), `lib/` (pure functions).

```
app/             Expo Router routes. Thin: each file re-exports a page or layout
src/
  app/           providers (Query, Toast, Auth), root layout, route guard, global.css
  pages/         screen layout only
  widgets/       blocks made of entities and features
  features/      one user action: form, mutation hook, schema
  entities/      data types, key factories, query hooks, small helpers
  shared/
    api/         fetch client, token storage, endpoint functions, API types, mock data
    ui/          Screen, GlassCard, Button, Chip, Toast, Skeleton ...
    lib/         toggleItem, form error helpers, shared Zod field rules
    config/      env values
    theme/       tokens.js (colors, radii, font sizes), the only place with them
```

Why `app/` and `src/app/` both exist: Expo Router reads routes from `app/` (set in `app.json`),
and FSD's top layer is `src/app/`.

## Notes

- Routes: `(auth)` sign-up and log-in; `(tabs)` clubs, host and profile; stack screens
  `club/[id]`, `club/[id]/apply`, `edit-profile`, `requests`, `going`.
- The Host tab opens Create club, or the host view of your club if you already host one.
- Toasts: `ToastProvider` is mounted in `src/app/providers`, but it lives in `shared/ui`
  so features can call `useToast()` (a lower layer cannot import from `app`).
- Offline: NetInfo feeds TanStack's `onlineManager`. Screens show a red "No internet connection"
  banner, and queries fail fast so lists show "Couldn't load ..." with Try again.
- Reduced motion: every animation checks `useReducedMotion()`.

## Tests

`npm test` covers the pure helpers (`getClubViewMode`, `getSeatsText`, date formatting, `toggleItem`,
form error helpers, filter and create-club mapping) and the Zod schemas.

## Changing the palette

Edit `src/shared/theme/tokens.js`. Tailwind and the TypeScript code both read it.

### End-to-end tests (server)

`pnpm test:e2e` (run in `server/`) needs PostgreSQL and Redis running (`brew install redis`, then `brew services start redis`; the tests use Redis database 15). It creates and migrates a separate database named like
yours with `_test` added (`angama` becomes `angama_test`), so your development data is never touched.
Tests run one file after another and empty the `User`, `Club` and `Application` tables before each test.

### Security (server)

- **Headers:** `helmet` sets the standard security headers on every response.
- **Rate limits:** 100 requests a minute per IP address on every route, and 5 a minute on `POST /auth/login`
  and `POST /auth/register`. Over the limit the server answers `429` with a `Retry-After` header.
  Counters live in memory, so they reset when the server restarts.
- **Refresh tokens:** `register` and `login` return `token` (short-lived) and `refreshToken` (30 days, one use).
  - `POST /auth/refresh` with `{ "refreshToken": "..." }` returns a new pair. The old refresh token stops working.
  - If an already used refresh token is sent again, all sessions of that user are closed.
  - `POST /auth/logout` with `{ "refreshToken": "..." }` ends that session and answers `204`.
  - Only a SHA-256 hash of each refresh token is stored in the `RefreshToken` table.

### API documentation and versions (server)

- **Docs:** start the server and open http://localhost:3000/docs. Press **Authorize** and paste the `token`
  from `POST /v1/auth/login` to try the protected routes. The same description as JSON is at `/docs/json`.
- **Versions:** every route lives under `/v1` (for example `/v1/clubs`). Only `GET /` is outside of any version.
  When a change would break existing apps, give the changed routes `@Version('2')` and keep the `/v1` ones working.
- **New routes:** give each one `@ApiOperation({ summary })`, `@ApiProperty` on its DTO fields and the answers it can
  return. A test fails if a route has no summary or tag, or a protected route is not marked as needing a token.

### Cache (server)

`GET /v1/clubs` is cached in Redis for 30 seconds, separately for every user and set of filters
(each club has a `myStatus` that is different for every user). `REDIS_URL` in `server/.env` sets the address,
`redis://localhost:6379` by default. Every change to clubs, applications or an organizer's name raises the number
in `clubs:version`, which is part of every key, so old entries are never read again. If Redis is down the
server answers from the database. New code that changes what the list shows must call
`cache.invalidate(CLUBS_CACHE)` after saving.

### Live requests for the host (server)

`GET /v1/requests/stream` is a Server-Sent Events stream (needs the `Authorization: Bearer` header). When someone applies to a club you host, you get an event right away:

```
event: request
data: {"id":"...","clubId":"...","userId":"...","message":"...","status":"pending","createdAt":"..."}
```

The event only says that a new application exists. Reload `GET /v1/clubs/:id/requests` to show who applied. Swagger UI cannot read the stream; try it with `curl -N -H "Authorization: Bearer <token>" http://localhost:3000/v1/requests/stream`.

Events live in the server's memory, so this works with one server instance. With several instances, send the events through Redis pub/sub instead. The browser `EventSource` cannot send headers, so the client needs an SSE library that can (for example `react-native-sse`).

### Email verification and password reset (server)

| Route | What it does |
| --- | --- |
| `POST /v1/auth/verify-email` `{ token }` | Confirms the email. The token works once and for 24 hours |
| `POST /v1/auth/resend-verification` (needs a login) | Mails a new token |
| `POST /v1/auth/forgot-password` `{ email }` | Mails a reset token. Always answers 204, so nobody can find out who is registered |
| `POST /v1/auth/reset-password` `{ token, password }` | Sets a new password and logs the user out everywhere. The token works once and for 1 hour |

Register mails the first token. `GET /v1/me` returns `emailVerified`; changing the email in `PATCH /v1/me` makes it `false` again. Nothing is blocked for users who have not verified yet. Tokens are stored only as a SHA-256 hash.

**Mail is not sent yet.** `MailService` (`server/src/mail/mail.service.ts`) only writes the email to the server log, so in development copy the token from there. To send real email, replace the body of `send` with an SMTP client such as nodemailer.

### Health check and avatar storage (server)

`GET /health` (no token, no `/v1`, not rate limited) answers `200 {"status":"ok"}` while PostgreSQL answers a `SELECT 1`, and an error status when it does not. Point the load balancer or the container health check at it. Redis is not checked: without it the club list still works, only slower.

Avatars (`POST /v1/me/avatar`) go to S3-compatible storage (AWS S3, Cloudflare R2, MinIO, ...) as `avatars/<uuid>.<ext>`, and the file's public address is saved in `User.avatarUrl`. **Without `S3_BUCKET` the files are saved in `server/uploads/` and served by the server itself** at `PUBLIC_URL/uploads/...` (`PUBLIC_URL` defaults to `http://localhost:3000`; on a phone use your computer's address). That is fine for development, not for production: the folder is lost when a container is replaced. For S3, set these in `server/.env`:

| Variable | Meaning |
| --- | --- |
| `S3_BUCKET` | Bucket name |
| `S3_PUBLIC_URL` | Address the pictures are opened from, no slash at the end, for example `https://files.example.com`. The bucket (or a CDN in front of it) must allow public reads |
| `AWS_ENDPOINT_URL` | Endpoint of the provider, for example `https://<account>.r2.cloudflarestorage.com` or `http://localhost:9000` for MinIO. Leave it out for AWS S3 |
| `AWS_REGION` | `auto` for R2, your region for AWS |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Keys that may write to the bucket |

The `AWS_*` variables are the standard ones that the AWS SDK reads by itself. Old avatars are not deleted when a user uploads a new one.

### Metrics and load testing (server)

`GET /metrics` (no `/v1`, no token) returns Prometheus text: `http_request_duration_seconds` (method, route, status), `cache_lookups_total` (`hit` or `miss` of the Redis club list) and the Node defaults. The route is the pattern (`/v1/clubs/:id`), never the real id, and unknown paths all become `unmatched`. **Do not expose `/metrics` to the internet**: scrape it inside the network or block it at the proxy.

**Prometheus and Grafana** (`brew install prometheus grafana`), from `server/`, each in its own terminal, with the server running on port 3000:

```bash
prometheus --config.file=monitoring/prometheus.yml
```

```bash
grafana cli --homepath /opt/homebrew/opt/grafana/share/grafana plugins install prometheus   # once
ANGAMA_DASHBOARDS=$PWD/monitoring/grafana/dashboards \
GF_PATHS_PROVISIONING=$PWD/monitoring/grafana/provisioning \
GF_SERVER_HTTP_PORT=3001 \
grafana server --homepath /opt/homebrew/opt/grafana/share/grafana --config /opt/homebrew/etc/grafana/grafana.ini
```

Open http://localhost:3001 (`admin` / `admin`), dashboard **Angama API**. Grafana uses port 3001 because the API uses 3000, and the Homebrew build of Grafana 13 needs the Prometheus plugin installed once.

**Load test** (`brew install k6`). It creates a user and a club, so run it against a test database with the rate limit off, never your real one:

```bash
DATABASE_URL=postgresql://.../angama_test THROTTLE_DISABLED=true pnpm start:prod
k6 run load/clubs.js     # 20 users for 45 seconds: list clubs, open one club
```

It fails when more than 1% of requests fail or p95 is above 300 ms.

### Docker (server)

`server/Dockerfile` builds the API in three steps (install and build, production-only dependencies, a small final image that runs as the `node` user and has a health check on `/health`). `server/docker-compose.yml` starts everything:

| Service | What it does |
| --- | --- |
| `db` | PostgreSQL 17 with its data in the `pgdata` volume. Not published to your computer, so it does not clash with a local PostgreSQL |
| `redis` | Redis for the club list cache |
| `rabbitmq` | RabbitMQ for the email queue |
| `migrate` | Runs `prisma migrate deploy` once and exits |
| `server` | The API on http://localhost:3000. Starts only after `migrate` succeeded and Redis is healthy. Local avatars go to the `uploads` volume |

```bash
cd server
docker compose up --build      # first start; later: docker compose up
docker compose down            # stop, keeps the data; add -v to delete the data too
```

`server/.env` is passed to the API, so it needs `JWT_SECRET` (and `PUBLIC_URL`, `S3_*` and `AWS_*` if you use them). `DATABASE_URL`, `REDIS_URL`, `RABBITMQ_URL` and `PORT` in that file are ignored: compose sets them to the containers. The compose file uses the throw-away database password `angama`, so it is for development only; change it before you put the stack on a server.

Not tested with a real Docker yet: I ran every Dockerfile step (install, `prisma generate`, build, production install, the migrate command and the server from those files) on the host, but not the image build or `docker compose up` itself.

### Email queue with RabbitMQ (server)

Emails (the confirmation and the password reset mail) go through a RabbitMQ queue, so the request does not wait for the mail server. It is **optional**: without `RABBITMQ_URL` the server sends the mail directly.

```
register / forgot-password  →  queue "mail"  →  consumer in the server  →  MailService.deliver (sends the mail)
                                   │ the consumer failed
                                   ▼
                              queue "mail.dead"  (kept for you to look at)
```

- `brew install rabbitmq`, `brew services start rabbitmq`, and add `RABBITMQ_URL=amqp://localhost:5672` to `server/.env`. `rabbitmqctl list_queues name messages consumers` shows the queues.
- Messages are persistent and the queues are durable. A message leaves the queue only after the consumer finished (`ack`); if the consumer throws, it goes to `mail.dead` and the next message is processed.
- With `RABBITMQ_URL` set the broker must be running: the server does not start without it, and it does not reconnect if the connection drops later (restart the server). If queueing a mail fails, the registration still works and the error is logged; the user can ask for a new mail with `POST /v1/auth/resend-verification`.
- Delivery is "at least once": in rare cases a mail is delivered twice. Nothing reads `mail.dead` and failed mails are not retried yet.
- `MailService.deliver` still only writes the mail to the log. Put the real SMTP call there.
- `pnpm test:e2e` needs RabbitMQ on `localhost:5672` for `test/queue.e2e-spec.ts` (like PostgreSQL and Redis for the other tests). It uses its own queue names and removes them.

### Production readiness (server)

| Setting in `server/.env` | Meaning |
| --- | --- |
| `DATABASE_URL`, `JWT_SECRET` | Required. The server refuses to start without them and names the missing ones |
| `CORS_ORIGINS` | Comma-separated list of web addresses that may call the API from a browser, for example `https://app.example.com,https://admin.example.com`. Not set = no CORS headers (the mobile app does not need them; `expo start --web` does) |
| `TRUST_PROXY` | Number of proxies in front of the server (`1` behind one load balancer). Without it the server sees the proxy's address for every user, so **all users share one rate limit** |

- **Shutdown** (`SIGTERM` or `SIGINT`, for example `docker stop` or a deploy): the server closes the live streams, waits up to 8 seconds for running requests to finish, then closes the connections, PostgreSQL, Redis and RabbitMQ and exits. Requests still running after 8 seconds are cut. `docker compose` waits 10 seconds before it kills the container.
- There is no roles guard on purpose: every permission is "you own this" (host-only routes check the club's host), and there is no admin role to protect.
