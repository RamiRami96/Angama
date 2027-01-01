# Telegram bot: discovery

What the code does today, checked at commit `dd1a509` on 2026-12-29. Paths start at the repository root.

This page describes the project before the bot and is not kept up to date. The mobile app was removed later: files in `client/` are in the Git tag `app-final`.

"Tested" means the behaviour was also seen on a running server with an empty test database, not only read in the code.

## 1. Main findings

1. **Input checks do not protect the bot.** Length and type checks live in the DTO classes and run only for HTTP requests. The bot will call the handlers directly and skip them all.
2. **Many rules exist only in the mobile app.** Seats from 2 to 30, dates in the future and title length are not checked by the server.
3. **Past clubs are not handled.** The server accepts a new club in the past and a request to a past club. A past club still blocks its host from creating another one.
4. **There is no time zone rule to follow.** The server stores UTC. The app shows the phone's local time. Telegram does not tell us the user's time zone.
5. **The rate limit would block the webhook.** All Telegram updates come from a few IP addresses, and the limit is 100 requests a minute for each address.
6. **A new queue can lose messages during a deploy.** The new worker must run before the new API servers.

Section 9 lists every conflict with the plan. Section 10 lists the questions.

## 2. Where the logic is

Most logic is in command and query handlers (NestJS CQRS), not in service classes. In this document "service" means either one.

| Area | Files |
| --- | --- |
| Auth | `server/src/auth/auth.service.ts`, `server/src/auth/auth.guard.ts` |
| Users | `server/src/me/me.service.ts` |
| Clubs | `server/src/clubs/commands/`, `server/src/clubs/queries/` |
| Requests | `server/src/applications/commands/`, `server/src/applications/queries/` |
| In-app notifications | Written by `server/src/applications/commands/apply-to-club.handler.ts` and `server/src/applications/commands/review-request.handler.ts`, read by `server/src/me/me.service.ts` |
| Live requests (SSE) | `server/src/applications/requests.stream.ts` |
| Outbox | `server/src/outbox/outbox.service.ts` writes and handles once, `server/src/outbox/outbox.relay.ts` sends to RabbitMQ |
| Queues and retries | `server/src/queue/queue.service.ts` |
| Worker | `server/src/worker.ts`, `server/src/worker.module.ts` |
| Email and push | `server/src/mail/`, `server/src/push/` |
| Nightly cleanup | `server/src/jobs/cleanup.service.ts` |
| Cache, counters, pub/sub | `server/src/cache/cache.service.ts` |

### How a notification travels

1. A handler saves the change, a `Notification` row and an `Outbox` row in one transaction.
2. The worker reads the outbox every second and publishes to RabbitMQ (`server/src/outbox/outbox.relay.ts`).
3. A consumer does the work, then saves the message ID in `ProcessedMessage` (`server/src/outbox/outbox.service.ts`). A crash between these two steps sends the message twice.
4. A failed job is tried 3 times, after 10 and 30 seconds, and then goes to a `.dead` queue (`server/src/queue/queue.service.ts`).

Without `RABBITMQ_URL`, push and email are sent directly by the API and are not retried (`server/src/push/push.service.ts`, `server/src/mail/mail.service.ts`).

## 3. What the bot can reuse

| Bot feature | Use | Missing |
| --- | --- | --- |
| Browse | `server/src/clubs/queries/find-clubs.handler.ts` | Going back a page, see 9.7 |
| One club | `server/src/clubs/queries/find-club.handler.ts` | |
| Apply | `server/src/applications/commands/apply-to-club.handler.ts` | Refuse a past club, check the message length |
| Withdraw | `server/src/applications/commands/withdraw-application.handler.ts` | |
| Leave | `server/src/applications/commands/leave-club.handler.ts` | |
| Approve, decline | `server/src/applications/commands/review-request.handler.ts` | |
| Requests to a club | `server/src/applications/queries/find-requests.handler.ts` | The applicant's city, and finding one request by ID |
| My clubs | `findGoing` and `findAllApplications` in `server/src/me/me.service.ts` | Pages for `findAllApplications`; `findGoing` also returns past clubs |
| Profile | `findMe` in `server/src/me/me.service.ts` | |
| Edit profile | `update` in `server/src/me/me.service.ts` | It always replaces name, email, city and interests together |
| Host | `server/src/clubs/commands/create-club.handler.ts` | All limits, see section 6 |
| Close a club | `server/src/clubs/commands/delete-club.handler.ts` | |

### What must move out of the HTTP layer

- **The checks in the DTO classes:** `server/src/applications/dto/apply.dto.ts`, `server/src/clubs/dto/create-club.dto.ts`, `server/src/clubs/dto/club-filters.dto.ts` and `server/src/me/dto/update-me.dto.ts`. They run in the `ValidationPipe` from `server/src/app.setup.ts`.
- **Create, then load the club:** a two-step call in `server/src/clubs/clubs.controller.ts`. The bot can repeat it.

The other controllers only pass data on. Handlers check permissions themselves, using the user ID they receive.

`server/src/me/me.module.ts` does not export `MeService`, so the bot module cannot use it yet.

### Error answers

Handlers throw HTTP exceptions with English texts. "You already applied" and "This club is full" are both 409, so the bot can only tell them apart by the text. Error codes would be safer.

## 4. User fields

From `server/prisma/schema.prisma` and `server/src/auth/dto/register.dto.ts`:

| Field | Database | API today |
| --- | --- | --- |
| `name` | required | 2 to 50 characters |
| `email` | required, unique, also unique in lower case | valid email |
| `passwordHash` | required | password of 8 to 72 characters |
| `city` | required, default `''` | not asked at sign-up; up to 50 characters in the profile |
| interests | separate table | at least one, at sign-up and in the profile |
| `avatarUrl`, `emailVerifiedAt` | optional | |

- The only interests are the 8 names added by `server/prisma/migrations/20261227140000_interests/migration.sql`. Unknown names are ignored without an error (tested).
- A Telegram first name can be shorter than 2 characters, so it can break the name rule.
- The index `User_email_lower_key` is written by hand in `server/prisma/migrations/20261224150243_user_email_lower/migration.sql` and is not in `server/prisma/schema.prisma`.
- `server/prisma/schema.sql` does not match the real database. Do not use it as a reference.

### Code that needs an email or a password

| Place | Problem for a Telegram user |
| --- | --- |
| `register`, `login`, `resendVerification`, `forgotPassword`, `resetPassword` in `server/src/auth/auth.service.ts` | Email login only. With an empty password hash, `bcrypt.compare` throws (tested), so the answer would be a 500 |
| `update` in `server/src/me/me.service.ts` | Calls `dto.email.toLowerCase()` |
| `remove` in `server/src/me/me.service.ts` | Deleting an account needs the password |
| `server/src/me/me.model.ts`, `server/src/me/dto/me.response.ts`, `server/src/auth/dto/auth.response.ts` | The type says email is never null |
| `client/src/shared/api/types.ts`, `client/src/features/edit-profile/model/useEditProfileForm.ts` | The app expects an email |

The worker does not read `User.email`. The address is already inside the message (`server/src/mail/mail.service.ts`).

## 5. Requests and seats

Statuses are `pending`, `approved` and `declined` (`server/prisma/schema.prisma`). There is no "withdrawn" status: withdrawing and leaving **delete** the row.

**Applying** (`server/src/applications/commands/apply-to-club.handler.ts`)
- The club must exist, must not be your own and must have a free seat.
- One request for each user and club, enforced by a unique index. A double press creates one request; the second gets a 409.
- The message can be empty.
- A past club is accepted (tested).
- After a decline, the user can never apply to that club again, and cannot withdraw the request (tested).
- After withdrawing or leaving, the user can apply again.

**Deciding** (`server/src/applications/commands/review-request.handler.ts`)
- Only the host can decide, and only once.
- The club and request rows are locked with `FOR UPDATE`, so two approvals cannot take the last seat. `server/test/applications.e2e-spec.ts` covers this.
- Declining works when the club is full. Approving does not.
- A withdrawn request gives "Request not found".

**Seats**
- Seats taken = approved requests. The host does not use a seat.
- Pending requests do not hold a seat. There is no waiting list.
- Leaving frees the seat at once (`server/src/applications/commands/leave-club.handler.ts`).
- A host cannot remove an approved member. No code exists for it.

**Hosting**
- One club for each user, enforced by a unique index on `hostId`. This includes past clubs (tested).
- Closing a club **deletes** it with all its requests (`server/src/clubs/commands/delete-club.handler.ts`). The host can then create a new one.
- A club cannot be edited or moved.

**Who is told today**

| Event | Told |
| --- | --- |
| New request | Host |
| Approved or declined | Applicant |
| Withdrawn, left, club deleted | Nobody |

## 6. Limits: app and server

The app's rules are in `client/src/features/create-club/model/schema.ts`, `client/src/features/apply-to-club/model/schema.ts` and `client/src/features/edit-profile/model/schema.ts`. The server's rules are in the DTO files from section 3.

| Field | App | Server |
| --- | --- | --- |
| Request message | up to 300 | up to 500 |
| Club title | 3 to 60 | not empty |
| Description | 10 to 500, required | not empty, required |
| Start | in the future | any valid date, also in the past |
| Duration | 60, 90 or 120 minutes | 1 minute or more |
| Seats | 2 to 30 | 1 or more |
| Language | English, Russian, Kazakh | any text |
| Place | 2 characters or more | not empty |
| Club interests | at least one | can be empty |
| City | 2 to 50 | up to 50, can be empty |

Tested: the server accepted a club with 1 seat in 2020, and a club with 100,000 seats and a title of 5,000 characters.

**Filters** (`server/src/clubs/queries/find-clubs.handler.ts`)
- Only clubs that have not started, 20 on a page.
- "This week" means the next 7 days, not Monday to Sunday.
- "Online" means the place is exactly `Online`. A host who types `online` is not found.
- Language must match exactly too.
- The list is cached for 30 seconds and refreshed when a seat or club changes.

## 7. Dates and time zones

- Every database connection uses UTC (`server/src/prisma/prisma.service.ts`, `server/pgbouncer/pgbouncer.ini`).
- Most columns are `TIMESTAMP` without a zone and hold UTC. Only `Application.appliedAt` is `TIMESTAMPTZ` (`server/prisma/schema.prisma`).
- The API returns UTC, such as `2030-01-15T18:00:00.000Z`.
- The app shows and reads the phone's local time and never names the zone (`client/src/entities/club/lib/formatClubDate.ts`, `client/src/features/create-club/lib/clubDate.ts`).
- Neither the club nor the user has a time zone.
- A date without a zone is read in the zone of the server computer. Tested on a UTC+5 computer: `18:00` was saved as `13:00Z`. The bot must always send the zone.
- The `date` filter uses UTC days.

## 8. Used only by the mobile client

### Repository

- `client/`: 265 files, with its own packages in `client/package.json`. It shares no code with the server.
- `README.md` describes the app. It also describes `EXPO_PUBLIC_USE_MOCKS`, which no longer exists in the code.
- **CI jobs: none.** The repository has no CI configuration.
- `postman/` and `.postman/` hold no requests.

### API endpoints

The bot will call handlers directly, so after MR 12 **no** `/v1` endpoint has a client.

| Endpoints | Used by the app |
| --- | --- |
| `/v1/auth/register`, `/v1/auth/login` | yes |
| `/v1/auth/refresh`, `logout`, `verify-email`, `resend-verification`, `forgot-password`, `reset-password` | **no** |
| `/v1/clubs/:id/stats`, `/v1/requests/stream` | **no** |
| All others in `server/src/clubs/clubs.controller.ts`, `server/src/applications/applications.controller.ts`, `server/src/me/me.controller.ts` | yes |

`/live`, `/ready`, `/health` and `/metrics` in `server/src/app.controller.ts` must stay.

### Server code, packages and settings

| Feature | Code | Packages | Environment variables |
| --- | --- | --- | --- |
| Login | `server/src/auth/` | `@nestjs/jwt`, `bcrypt` | `JWT_SECRET`, `JWT_ACCESS_TTL` |
| Email | `server/src/mail/` | `nodemailer` | `SMTP_URL`, `MAIL_FROM` |
| Push | `server/src/push/` | none | `EXPO_PUSH_URL`, `EXPO_ACCESS_TOKEN` |
| Photo upload | `server/src/storage/`, `uploadAvatar` in `server/src/me/me.service.ts` | `@aws-sdk/client-s3` | `S3_BUCKET`, `S3_PUBLIC_URL`, `SHARED_UPLOADS`, `PUBLIC_URL` |
| Live requests | `server/src/applications/requests.stream.ts` | none | |
| API docs | `server/src/swagger.ts` and notes in the DTO files | `@nestjs/swagger` | |
| Browser access | `server/src/app.setup.ts` | none | `CORS_ORIGINS` |

- `JWT_SECRET` is required by the API and the worker (`server/src/config/validate-env.ts`).
- The app's own variable is `EXPO_PUBLIC_API_URL` (`client/src/shared/config/env.ts`).
- Push cannot work from this code: `client/src/entities/notification/model/usePushToken.ts` needs an Expo project ID, and `client/app.json` has none.

### Database

- `User.email`, `User.passwordHash`, `User.emailVerifiedAt`
- `RefreshToken`, `PushToken`, `EmailToken` and the type `EmailTokenType`
- `User.avatarUrl`, if photos are dropped
- `Notification` and its monthly partitions, if the bot has no notification list. The worker creates the partitions every night (`server/src/jobs/cleanup.service.ts`).

### Real data

**Not known. Only the owner can answer.**

- The repository has no production address, deploy settings or app store build settings.
- The database in the local `server/.env` was not running, so its rows were not counted.

## 9. Conflicts with the plan

**9.1 Webhook needs HTTPS (MR 1).** Telegram sends updates only to a public HTTPS address. `server/nginx/docker.conf` listens on plain port 80. The current `location /` in `server/nginx/proxy.conf` already passes the webhook on, so only HTTPS is missing.

**9.2 Rate limit (MR 1).** `server/src/app.module.ts` allows 100 requests a minute for each IP address. The webhook must skip this limit and use one for each Telegram user.

**9.3 Redis (MR 1).** `server/src/cache/cache.service.ts` has no locks and no general read and write. Most of its methods hide Redis errors. For update order and duplicates the bot must fail instead, so that Telegram sends the update again. Redis in `server/docker-compose.yml` has no volume, so unfinished conversations are lost when its container is replaced.

**9.4 Route rules (MR 1).** New routes get the `/v1` prefix, and `server/test/docs.e2e-spec.ts` requires a login token on every documented route. The webhook must be left out of the API docs.

**9.5 Interests at the start (MR 3).** The backend requires a name and at least one interest. It does not require a city.

**9.6 Cached dates (MR 4).** `server/src/clubs/queries/find-clubs.handler.ts` returns `startsAt` as a `Date` the first time and as text from the cache (tested). HTTP hides this. The bot must accept both.

**9.7 Back and Next (MR 4).** A page cursor is 90 bytes (tested) and a Telegram button holds 64. Cursors also go only forward. The bot must keep the filter and position in Redis.

**9.8 Sample clubs (MR 4).** One user can host one club, so the script must create one user for each club.

**9.9 Past clubs (MR 5).** The plan wants requests to past clubs refused. That is a new server rule and also changes the API for the app.

**9.10 New queue (MR 6).** RabbitMQ accepts a message to a queue that does not exist, and drops it (tested). An old worker would lose Telegram messages this way. Start the new worker first, or create the queue before publishing.

**9.11 Telegram limits (MR 6).** Retry delays are fixed, so the wait time Telegram returns cannot be used yet. Permanent errors are also retried. The worker has no Redis connection for a shared limit: no `CacheModule` in `server/src/worker.module.ts` and no `REDIS_URL` for it in `server/docker-compose.yml`.

**9.12 Hosting steps (MR 9).** The 7 steps leave out the **description**, which the server and database require. They also leave out interests, which the app requires.

**9.13 Finished clubs (MR 9).** A host must delete a finished club before creating a new one.

**9.14 Reminders (MR 10).** A club cannot be moved today, so only closed clubs and members who left need handling. Timers run only in the worker, not in the API servers.

**9.15 Worker monitoring (MR 11).** The worker has no metrics endpoint, and `server/docker-compose.yml` has no Grafana. Failed jobs are logged but not sent to Sentry: the only `captureException` is in `server/src/common/all-exceptions.filter.ts`.

**9.16 Features the plan does not mention (MR 11).** Text search, a filter by club type, photos, deleting your account, sharing a club, and the notification list with unread marks.

**9.17 A reference that cannot be removed (MR 12).** A comment in the interests migration names a client file. Prisma stores a checksum of every applied migration, so that file should not change. MR 12 needs this one exception.

**9.18 Tests depend on login (MR 13).** 25 of the 27 e2e files register users or call the auth API, mostly through `server/test/helpers.ts`. `server/load/clubs.js` does too. These tests must move to handlers or bot updates before the endpoints go. This is probably the largest part of MR 13.

**9.19 Photos (MR 13).** The plan does not say whether photo storage is removed.

**9.20 Unmerged branch.** `finish-server` has 3 commits that are not in main. One removes board games, which main still has. Another rejects login tokens of deleted users, which main still accepts until they expire.

## 10. Open questions

| # | Question | Needed for | Suggestion |
| --- | --- | --- | --- |
| 1 | Do real users, clubs or requests exist? Where? | MR 2 | If not, no account linking is needed |
| 2 | Which public HTTPS address will the webhook use? | MR 1, live test only | A tunnel for development; decide on hosting before MR 11 |
| 3 | Is `finish-server` abandoned? | MR 1 | Ignore it, and keep games |
| 4 | Ask for interests at the start? | MR 3 | Yes, as buttons. Take the name from Telegram and ask only if it breaks the rule |
| 5 | Which time zone does the bot show and read? | MR 4 | One zone from a setting, always written next to the time |
| 6 | Add search and the club type filter? | MR 4 | Type filter yes, search later |
| 7 | Refuse requests to past clubs on the server? | MR 5 | Yes, for the app too |
| 8 | Message limit: 300 or 500? | MR 5 | 500, the server's rule today |
| 9 | Tell members when a club is closed, and the host when someone leaves? | MR 6 | Yes for a closed club |
| 10 | Add description and interests to hosting? | MR 9 | Description as a step, interests optional |
| 11 | Can a host create a new club after the old one has finished? | MR 9 | Yes, but it needs a database change |
| 12 | Move the app's limits for clubs to the server? | MR 9 | Yes |
| 13 | Keep photos, account deletion and the notification list? | MR 8, 13 | Keep account deletion, drop the other two |

## 11. Tests before the bot

Run on 2026-12-29 at `dd1a509`:

| Check | Result |
| --- | --- |
| Server lint and type check | passed |
| Server unit tests | 273 passed |
| Server e2e tests | 192 passed, 3 skipped |
| Client type check | passed |
| Client tests | 68 passed |

The 3 skipped tests need a read replica (`server/test/replica.e2e-spec.ts`). The e2e tests ran on temporary PostgreSQL 15, Redis and RabbitMQ. `server/docker-compose.yml` uses PostgreSQL 17.
