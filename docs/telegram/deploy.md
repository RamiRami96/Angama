# Telegram bot: put it on a server

From nothing to a live bot. Later work is in the [runbook](runbook.md).

## 1. What you need

- A bot from [@BotFather](https://t.me/BotFather). Use another one than for development.
- A server with Ubuntu, 2 processors, **4 GB of memory** and 40 GB of disk. `postgres/postgresql.conf` is made for 4 GB.
- A domain or subdomain, such as `bot.example.com`. Add an `A` record that points to the IP address of the server.
- Open ports 22, 80 and 443 in the firewall of the server. Nothing else has to be reachable.

Check the domain on your computer. It must show the IP address of the server:

```bash
dig +short bot.example.com
```

## 2. Start it

Log in to the server and install [Docker](https://docs.docker.com/engine/install/ubuntu/). Then:

```bash
git clone <address of the repository> Angama
cd Angama/server
cp .env.example .env
chmod 600 .env
nano .env                      # fill in everything except TELEGRAM_ALERT_CHAT_ID
docker compose up -d --build   # the first time takes some minutes
docker compose ps
```

All services must be `Up`, and `server` also `healthy`. `migrate` is not in the list: it ends when it is done. If something is missing, look at its logs, for example `docker compose logs caddy`.

Open `https://bot.example.com/ready`. It must show `{"status":"ok"}` without a warning about the certificate.

| You see | Reason |
| --- | --- |
| No answer | The firewall, or the domain does not point to the server |
| A certificate error | `docker compose logs caddy`. Let's Encrypt must reach port 80, and the domain must be right |
| 502 | nginx or the servers do not run: `docker compose logs nginx server` |
| 404 | The address is not `/ready`. Only `/ready` and the webhook can be reached from outside |

## 3. Connect Telegram

```bash
docker compose run --rm server node scripts/telegram.mjs set https://bot.example.com
docker compose run --rm server node scripts/telegram.mjs info
```

Send `/start` to the bot and sign up.

## 4. Check the privacy text

Send `/privacy`. Read every sentence and ask: is this true for my server?

- "Questions" shows your `TELEGRAM_CONTACT`, and you read the messages that arrive there.
- "Backups can keep data longer" is true: the server keeps them for 14 days. Delete your own copies too after some time.
- With `SENTRY_DSN`, errors go to another company, Sentry. The text does not say so. Add it in `src/telegram/texts.ts` if you use Sentry.

## 5. Get alerts

Follow [Alerts](runbook.md#alerts) in the runbook: find your chat ID, put it in `.env`, send the test.

## 6. Test the backup

The first one is made at the start, then one every 24 hours.

```bash
docker compose exec backup sh /backup.sh test
```

It restores the newest backup into a second database and shows the numbers of both. They must be the same, except for what happened since the backup.

The backups are on the same server, so they are lost together with it. Run this on **your own computer** now, and then once a week:

```bash
ssh user@bot.example.com 'cd Angama/server && docker compose exec -T backup sh /backup.sh latest' > angama.dump
```

## 7. A check from outside

If the whole server is down, it cannot send an alert. Use an uptime service, such as UptimeRobot or Better Stack:

- Address: `https://bot.example.com/ready`
- Every 5 minutes, and the answer must be 200
- It writes to your email or phone, and not through this bot

Test it: `docker compose stop caddy`, wait for the message, then `docker compose start caddy`.

## 8. At the end

Go through the [launch checklist](launch.md).

Grafana, Prometheus and Alertmanager can only be opened on the server. To see them on your computer, run this and open `http://localhost:3001`:

```bash
ssh -L 3001:localhost:3001 -L 9090:localhost:9090 user@bot.example.com
```

## Update to a new version

```bash
docker compose exec backup sh /backup.sh now
git pull
docker compose up -d --build
```
