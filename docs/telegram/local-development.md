# Telegram bot: local development

You need the server running on your computer (see the [README](../../README.md)) with Redis.

## 1. Create a bot for development

Write to [@BotFather](https://t.me/BotFather) in Telegram, send `/newbot` and copy the token. Do not use the token of the live bot: one bot cannot have a webhook and local polling at the same time.

## 2. Add the settings to `server/.env`

```bash
TELEGRAM_BOT_ENABLED=true
TELEGRAM_BOT_TOKEN="the token from BotFather"
TELEGRAM_WEBHOOK_SECRET="any 16 to 256 letters, digits, _ or -"
```

`openssl rand -hex 32` makes a good secret. Never commit these values.

## 3. Start the server and fetch updates

In two terminals, both in `server/`:

```bash
pnpm start:dev
```

```bash
pnpm telegram poll
```

Send `/start` to your bot. `poll` fetches updates from Telegram and passes them to the webhook on your computer. The server runs the same code as in production, and you need no public address.

## 4. Add sample clubs

```bash
pnpm sample-clubs            # 25 clubs for every filter, some of them full
pnpm sample-clubs --remove
```

Run it again when the clubs are in the past. It works only with a database on your computer.

## How the webhook behaves

| Answer | Meaning |
| --- | --- |
| 200 | Done, or already done before |
| 401 | The secret is wrong or missing |
| 404 | `TELEGRAM_BOT_ENABLED` is not `true` |
| 500 | The update failed, for example because Telegram or Redis did not answer |
| 503 | Another update of the same chat took too long |

After any answer except 200, Telegram sends the update again. `poll` does the same.

## Messages from the bot

When somebody applies, is approved or declined, a member leaves or is removed, or a club is changed or deleted, the worker writes to the user. It also sends a reminder 2 hours before a club starts. Without `RABBITMQ_URL` the server sends these messages itself and does not try again, and there are no reminders.

- A failed message is tried 3 times and then waits in the queue `telegram.dead`. Send it again with `pnpm replay telegram`.
- When you turn the bot on, restart the worker first. RabbitMQ drops messages for a queue that no worker has created yet.

## Real webhook

Telegram needs a public HTTPS address. `server/nginx/docker.conf` has no HTTPS yet.

```bash
pnpm telegram set https://example.com   # updates go to https://example.com/telegram/webhook
pnpm telegram info                      # the address, waiting updates and the last error
pnpm telegram delete
```

The Docker image has no pnpm. There, run `docker compose run --rm server node scripts/telegram.mjs info`.

## Tests

The tests never call Telegram. `server/test/fake-telegram.ts` starts a fake Telegram server, and the tests point `TELEGRAM_API_URL` to it.

```bash
pnpm test:e2e test/telegram
```
