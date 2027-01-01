import type { RequestOptions } from 'node:http';

export function hideBotToken({ protocol, hostname, path }: RequestOptions): Record<string, string> {
    if (!path || !/^\/(file\/)?bot\d+:/.test(path)) return {};

    return { 'url.full': `${protocol}//${hostname}${path.replace(/\/bot[^/]+/, '/bot<hidden>')}` };
}
