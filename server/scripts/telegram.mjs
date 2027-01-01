import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { Api } from 'grammy';

const USAGE = `Usage: pnpm telegram <command>
  set <https address>   Telegram sends updates to <address>/telegram/webhook, and shows the commands in the / menu
  delete                Telegram stops sending updates
  info                  Shows the address, the waiting updates and the last error
  poll                  Only for local development: fetches updates and passes them to the server on this computer`;

const ALLOWED_UPDATES = ['message', 'callback_query'];

// The same as in the help text of the bot (src/telegram/texts.ts)
const MENU = [
    { command: 'start', description: 'Begin' },
    { command: 'cancel', description: 'Stop the current question' },
    { command: 'privacy', description: 'What I save about you' },
    { command: 'help', description: 'Show what I can do' },
];

// Only in private chats: the bot is silent in groups.
const setMenu = (api) => api.setMyCommands(MENU, { scope: { type: 'all_private_chats' } });

if (existsSync('.env')) process.loadEnvFile();

const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret, TELEGRAM_API_URL: apiRoot, PORT = '3000' } = process.env;

const commands = {
    async set(api, address) {
        if (!address?.startsWith('https://')) throw new Error('Telegram needs an address that starts with https://');

        const url = `${address.replace(/\/+$/, '')}/telegram/webhook`;

        await api.setWebhook(url, { secret_token: secret, allowed_updates: ALLOWED_UPDATES });
        await setMenu(api);
        console.log(`Telegram now sends updates to ${url}`);
    },

    async delete(api) {
        await api.deleteWebhook();
        console.log('The webhook is removed');
    },

    async info(api) {
        console.log(await api.getWebhookInfo());
    },

    async poll(api) {
        const { url } = await api.getWebhookInfo();

        if (url) throw new Error(`This bot has a webhook (${url}). Use another bot for development, or run "pnpm telegram delete"`);

        await setMenu(api);
        console.log(`Waiting for updates, passing them to port ${PORT}. Stop with Ctrl+C`);

        for (let offset = 0; ;) {
            for (const update of await api.getUpdates({ offset, timeout: 30, allowed_updates: ALLOWED_UPDATES })) {
                // Like Telegram: the same update again until the server accepts it.
                while (!(await deliver(update))) await sleep(2000);

                offset = update.update_id + 1;
            }
        }
    },
};

async function deliver(update) {
    const status = await fetch(`http://localhost:${PORT}/telegram/webhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret },
        body: JSON.stringify(update),
    }).then((res) => res.status, () => 'no answer');

    console.log(`Update ${update.update_id}: ${status}`);

    return status === 200;
}

const [name, argument] = process.argv.slice(2);

try {
    if (!Object.hasOwn(commands, name ?? '')) throw new Error(USAGE);
    if (!token || !secret) throw new Error('Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET first');

    await commands[name](new Api(token, { apiRoot }), argument);
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
