import type { RequestOptions } from 'node:http';

// The address of every Telegram call contains the bot token, and tracing saves addresses.
export function hideBotToken({ protocol, hostname, path }: RequestOptions): Record<string, string> {
    if (!path || !/^\/(file\/)?bot\d+:/.test(path)) return {};

    return { 'url.full': `${protocol}//${hostname}${path.replace(/\/bot[^/]+/, '/bot<hidden>')}` };
}
