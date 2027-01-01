# Telegram bot: runbook

For whoever runs the live bot. All commands run in `server/` with Docker. For the first time, follow [put it on a server](deploy.md). For work on your own computer, see [local development](local-development.md).

The settings are in `server/.env`. After a change, `docker compose restart` is **not enough**: it keeps the old values. Use `docker compose up -d server worker`.

| I want to | Go to |
| --- | --- |
| Stop the bot now | [Turn the bot off](#turn-the-bot-off) |
| Go back to an older version | [Roll back](#roll-back) |
| Find out why the bot is silent | [The bot does not answer](#the-bot-does-not-answer) |
| Get alerts in Telegram, or know what one means | [Alerts](#alerts) |
| Save or restore the database | [Back up the database](#back-up-the-database) |
| Replace a leaked token | [Change the token](#change-the-token) |

## Turn the bot on

You need a public HTTPS address. Caddy adds it when `DOMAIN` and `COMPOSE_PROFILES=https` are in `.env`, see [put it on a server](deploy.md).

1. Set `TELEGRAM_BOT_ENABLED=true`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` in `.env`.
2. Start the worker first. RabbitMQ drops messages for a queue that no worker has created yet.
   ```bash
   docker compose up -d worker
   docker compose up -d server
   ```
3. Tell Telegram the address, then check it. `set` also fills the `/` menu, so run it again when a command changes:
   ```bash
   docker compose run --rm server node scripts/telegram.mjs set https://example.com
   docker compose run --rm server node scripts/telegram.mjs info
   ```
4. Send `/start` to the bot.

## Turn the bot off

1. Set `TELEGRAM_BOT_ENABLED=false` in `.env`.
2. `docker compose up -d server worker`

The webhook then answers 404 and the bot sends nothing. People have no other way in.

- Telegram keeps new updates for up to 24 hours and tries again. If you turn the bot on within that time, it answers them.
- Messages that were already in the queue wait there and are sent when the bot is on again. To throw them away:
  ```bash
  docker compose exec rabbitmq rabbitmqctl purge_queue telegram
  ```
- To stay off for longer, also remove the webhook, with the token still in `.env`: `docker compose run --rm server node scripts/telegram.mjs delete`

## Roll back

Turning the bot off is faster and is often enough. To go back to an older version:

```bash
git checkout <older commit>
docker compose up -d --build
```

- **The oldest version that works with the database is `ded610d`.** The migration `remove_app_data` deleted the tables and columns of the app. In `ded610d` the nightly cleanup fails, everything else works.
- **To go back further,** first [restore the backup](#back-up-the-database) from before that migration. Everything that happened after the backup is lost.
- **Messages about a member who left or was removed, or about a changed club,** that were already queued fail 3 times in a version that does not know them, and wait in `telegram.dead`. Other messages are still sent.

The rest is only for versions before `ded610d`, with a restored backup:

- **Before the login was removed (`d904e63` and older):** these versions do not start without `JWT_SECRET` in `.env`. They only need some long random text, so keep the line there.
- **Before the bot (`dd1a509` and older):** the webhook answers 404. People who signed up in Telegram cannot log in to the app, because they have no password. Their clubs stay visible. Without the bot, people need the app, which is in the tag `app-final`.
- **Before reminders (`b0ec7b0` and older):** reminders that were already queued fail 3 times and wait in `telegram.dead`. Other messages are still sent.
- **Unfinished questions** are lost if the older version does not know them. The bot answers "Sorry, I do not understand that".

## Back up the database

The service `backup` saves the database every 24 hours to `server/backups` and deletes files older than 14 days. They hold names, Telegram IDs and messages, so keep them private.

```bash
docker compose exec backup sh /backup.sh now    # one more, before every update
docker compose exec backup sh /backup.sh test   # restores the newest into a second database and compares the numbers
```

**They are on the same computer as the database.** Copy the newest one to your own computer regularly:

```bash
ssh user@bot.example.com 'cd Angama/server && docker compose exec -T backup sh /backup.sh latest' > angama.dump
```

If a migration stops with an error, it changes nothing, but the next start refuses to go on (`P3009`). Remove the reason, for example `lock timeout` means that something else held a table for over 5 seconds. Then allow it again with the name from the error:

```bash
docker compose run --rm migrate pnpm exec prisma migrate resolve --rolled-back <migration> --config prisma7.config.ts
docker compose up -d --build
```

To go back to a backup, **everything after it is lost**. Choose a file with `ls backups`. The broken database is kept as `angama_old`:

```bash
docker compose stop nginx server worker
docker compose exec db psql -U angama -d postgres -c 'ALTER DATABASE angama RENAME TO angama_old'
docker compose exec db createdb -U angama angama
docker compose exec backup pg_restore -d angama --exit-on-error /backups/<file>
git checkout <the version from the time of the backup>
docker compose up -d --build
```

## Check the webhook

```bash
docker compose run --rm server node scripts/telegram.mjs info
```

| Field | Good | Otherwise |
| --- | --- | --- |
| `url` | Your address with `/telegram/webhook` | Empty: run `set` |
| `pending_update_count` | 0 or close to it | Growing: Telegram cannot deliver updates, see `last_error_message` |
| `last_error_message` | Missing, or old by `last_error_date` | See the table below |

| Telegram says | Meaning |
| --- | --- |
| 401 | The secret is different: run `set` again |
| 404 | The bot is off, or the address is wrong |
| 500 | The update failed: look at the server logs |
| 502, 503 or a timeout | nginx or the servers do not answer, or one chat is very busy |
| An SSL error | The certificate is wrong or has ended: `docker compose logs caddy` |

## Change the token

Do this at once if the token was seen by anybody else. Whoever has it controls the bot.

1. Send `/revoke` to [@BotFather](https://t.me/BotFather) and choose the bot. The old token stops working, and the bot is silent until step 3.
2. Put the new token in `.env`.
3. `docker compose up -d server worker alertmanager`
4. Run `telegram.mjs set https://example.com` again, as in [Turn the bot on](#turn-the-bot-on), then `info`.

## Change the webhook secret

1. Make a new one with `openssl rand -hex 32` and put it in `.env`.
2. `docker compose up -d server`
3. Run `telegram.mjs set https://example.com` again.

Between steps 2 and 3 the servers refuse updates with 401. Nothing is lost: Telegram sends them again.

## The bot does not answer

1. `docker compose ps`: are `server`, `worker`, `redis` and `nginx` up?
2. Run `info`, see [Check the webhook](#check-the-webhook).
3. Look at the logs: `docker compose logs --since 10m server | grep -i "update\|error"`
   - No lines about updates: they do not arrive. The problem is the address, Caddy, nginx or the webhook.
   - `Update … failed`: the error is next to it.
   - `Update … done`: the bot answered. Maybe the user has blocked it.
4. Does the bot answer, but nobody hears about new requests? Then it is the worker: `docker compose logs --since 10m worker`

The bot cannot work without Redis. Updates fail then, and Telegram sends them again.

## Alerts

The bot sends them to one chat: 🔴 when something breaks, again every 12 hours while it is broken, and 🟢 when it is over. All alerts are also on the Prometheus page, `http://localhost:9090/alerts`. The charts are in Grafana, `http://localhost:3001`, "Angama Telegram bot".

To get them:

1. Send `/start` to the bot and sign up. A bot cannot write to you first.
2. Find your chat ID. This shows the newest users:
   ```bash
   docker compose exec db psql -U angama -d angama -c 'SELECT name, "telegramChatId" FROM "User" ORDER BY "createdAt" DESC LIMIT 5'
   ```
3. Put it in `.env` as `TELEGRAM_ALERT_CHAT_ID`. `TELEGRAM_BOT_TOKEN` must be there too.
4. `docker compose up -d prometheus alertmanager`
5. Send a test. It arrives after about 30 seconds, and its end within about 10 minutes:
   ```bash
   docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert add Test --annotation=summary=Hello
   ```

If nothing arrives, look at `docker compose logs alertmanager`. Without a chat ID it says "alerts are sent to nobody".

- They also come when the bot is turned off.
- **No message comes when the whole computer, its internet or Telegram is down.** Only a check from outside notices that, such as an uptime service that opens your address.

| Alert | What to do |
| --- | --- |
| `ServerDown` | `docker compose ps`, then the server logs. `docker compose up -d server` starts a missing one |
| `BotUpdatesFail` | Look for "failed" in the server logs. Often Telegram, Redis or PostgreSQL does not answer. If it began with a new version, roll back |
| `BotSlow` | Look at `DatabasePoolFull` and `SlowRequests` first, then at Redis |
| `BotMessagesFail` | Look at the worker logs. `refused` means Telegram does not accept the text, `failed` means it could not be reached. Refused messages are also in Sentry |
| `BotQueueLong` | Is the worker up? After many messages at once, Telegram can ask it to wait. The log then says "Telegram asks to wait" |
| `WorkerDown` | `docker compose up -d worker`. Nothing is lost: messages wait in the database or in RabbitMQ |
| `OutboxStuck` | The worker does not reach RabbitMQ. Check both |
| `BackupFailed` | `docker compose logs backup`. Often the disk is full: `df -h`. It tries again every 10 minutes. Comes straight from `backup`, so it is not on the Prometheus page |
| `DeadLetters` | Messages failed 3 times. The error is in Sentry and the worker logs. Remove the reason, then send them again as below |

Send dead messages again:

```bash
docker compose run --rm worker node scripts/replay-dead.mjs telegram
```

Think first: people get these messages late. A reminder is left out if its club has started, and a request if it is already answered.

RabbitMQ in `docker-compose.yml` has no volume. If its container is removed, the messages in its queues are lost.

## What was tested

On 2026-12-31, with three servers, the worker, PostgreSQL, Redis, RabbitMQ and a fake Telegram: off and on, going back to MR 8 (`e754ad4`) and to the version before the bot (`dd1a509`), a replay of dead messages, a new token and a new secret.

On 2027-01-01, without Docker: the steps of the `Dockerfile`, the finished build behind Caddy with a certificate for localhost, `backup.sh` with a restore, and the alerts through Alertmanager.

**Not tested:** the Docker commands on this page, a certificate from Let's Encrypt and the real Telegram.
