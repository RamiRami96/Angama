# Telegram bot: ready for the launch?

The bot has replaced the mobile app. This page compares them and lists what to check before the launch.

The code of the app is in the Git tag `app-final`. The server no longer has the login and the API that the app needs, so the app works only together with the server of that tag.

## Still open

- [ ] Decide about the [missing features](#missing-in-the-bot)
- [ ] The bot runs on a server with HTTPS, see [put it on a server](deploy.md)
- [ ] Set `TELEGRAM_ALERT_CHAT_ID` and send a test alert, see the [runbook](runbook.md#alerts)
- [ ] Set `TELEGRAM_CONTACT`, and read `/privacy` once: is everything true for the live bot, also the hosting, backups and Sentry?
- [ ] The [manual test](#manual-test) with the real Telegram
- [ ] One [test of restoring a backup](deploy.md#6-test-the-backup), and a copy on another computer
- [ ] A [check from outside](deploy.md#7-a-check-from-outside) for when the whole server is down

## Missing in the bot

| Feature of the app | How much it matters | Suggestion |
| --- | --- | --- |
| Profile photo | Low: the bot shows no photos | Leave out |
| Notification list with unread marks | Low: the chat itself is the list | Leave out |
| Declined requests and finished clubs in your lists | Low: the bot sends a message about a decline | Leave out |

**Accounts do not move.** Somebody who uses both the app and the bot has two accounts, and nothing connects them. There were no real users in the app when it was removed.

## The same in both

| Feature | App | Bot |
| --- | --- | --- |
| Sign up | Name, email, password, interests | `/start`, interests. No password |
| Browse clubs, several filters at once | Yes | Find a club |
| Text search | Yes | Find a club, Search by text |
| Club details | Yes | Yes |
| Apply with a message | Yes | Yes, up to 500 characters |
| Withdraw a request | Yes | Yes |
| Leave a club | Yes | My clubs |
| Your clubs and requests | Yes | My clubs |
| Create a club | One form | 9 steps |
| Interests of a club, at least one | Yes | A step of Host a club, shown in the club |
| Approve and decline requests | Yes | In the message, or My clubs |
| Close your club | Yes | My clubs |
| Change name, city and interests | Yes | Profile |
| Share a club | Text only | Text with a link that opens the club in the bot |
| Delete your account | With the password | With a confirmation |
| News about requests | Push | Message |

## Only in the bot

- Clubs can be filtered by interest.
- Members and people who wait for an answer are told when a club is closed.
- A reminder 2 hours before the start.
- Every date names its time zone.
- The host sees who is coming, and is told when a member leaves before the start.
- The host can edit the club before the start. Guests are told about a new type, date, length, language or place.
- The host can remove a guest before the start. The guest is told and cannot apply to this club again.

## Manual test

You need a bot from [@BotFather](https://t.me/BotFather) and two Telegram accounts, here **Host** and **Guest**. No public address is needed: start the server, the worker and `pnpm telegram poll` as in [local development](local-development.md). Set `RABBITMQ_URL`, so that messages go through the worker.

**Start**
- [ ] Both: `/start`, choose interests, Done. The menu with four buttons appears.
- [ ] Guest: type `/`. Telegram shows `/start`, `/cancel`, `/privacy` and `/help`. If not, open the chat again.
- [ ] Guest: `/start` again. The bot knows you and asks nothing.

**Host a club**
- [ ] Host: Host a club. Try `31 Feb 2030` as the date and `31` as seats: both are asked again.
- [ ] Host: press Done without an interest: the bot asks again. Choose two. Both are in the summary.
- [ ] Host: finish with a start in about 2 hours and 10 minutes. The summary is right, the time too. Publish.
- [ ] Host: Host a club again. The bot shows the club and starts no new one.

**Apply**
- [ ] Guest: Find a club, choose two filters together, Show clubs, Next and Back.
- [ ] Guest: Change filter, Interests, choose one of the club's interests, Done, Show clubs. The club appears. With only another interest it does not.
- [ ] Guest: Change filter, Search by text, type a part of the club's name. The club appears. Try it in Russian or Kazakh too.
- [ ] Guest: open the club and apply with a message that has an emoji and `<b>bold</b>`.
- [ ] Host: the message arrives with exactly this text.
- [ ] Guest: withdraw. Host: press Approve. The bot says that the request no longer exists.
- [ ] Guest: apply again. Host: My clubs, the club, Waiting requests, approve. Guest gets a message.
- [ ] Host: My clubs, the club, Who is coming. Guest is in the list.
- [ ] Host: the club, Edit. Change the place, then the time. Guest gets a message each time. Change the name: Guest gets none.

**Share**
- [ ] Host: press Share on the club and send it to Guest. The text is right. Guest opens the link and sees the club.
- [ ] Open the link with an account that has never used the bot, if you have a third one. After the sign-up, the club appears.

**Afterwards**
- [ ] Both: the reminder arrives 2 hours before the start.
- [ ] Guest: leave the club. Its free seat is back, and Host gets a message.
- [ ] Guest: apply, Host: decline. Guest gets a message.
- [ ] With a new club: Guest is approved. Host: Who is coming, Guest, Remove from the club. Guest gets a message and cannot apply again.
- [ ] Host: close the club. Host a club starts at step 1.

**Profile and limits**
- [ ] Guest: change the name, the city and the interests.
- [ ] Guest: press an old button far up in the chat. It answers and does not keep loading.
- [ ] Guest: block the bot. Host does something that would send Guest a message. Nothing breaks. Guest unblocks it and sends `/start`.
- [ ] Guest: delete the account. `/start` begins again.

**On and off**, see the [runbook](runbook.md)
- [ ] Turn the bot off, send `/start`, turn it on. The answer comes late, and once.
