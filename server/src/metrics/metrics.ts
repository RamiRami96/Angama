import { collectDefaultMetrics, Counter, Gauge, Histogram, register } from '@prometheus-io/client';

collectDefaultMetrics();

export const httpDuration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'Time to answer a request',
    labelNames: ['method', 'route', 'status'],
});

export const cacheLookups = new Counter({
    name: 'cache_lookups_total',
    help: 'Club list lookups in Redis',
    labelNames: ['result'],
});

export const outboxOldest = new Gauge({
    name: 'outbox_oldest_unpublished_seconds',
    help: 'Age of the oldest outbox row that no worker has published yet',
});

export const dbPool = new Gauge({
    name: 'db_pool_connections',
    help: 'Database connections of this process (total, idle) and requests that wait for one (waiting)',
    labelNames: ['state'],
});

export const oldestTransaction = new Gauge({
    name: 'db_oldest_transaction_seconds',
    help: 'Age of the oldest open transaction in the database. VACUUM cannot remove rows that died after it started',
});

export const deadRows = new Gauge({
    name: 'db_dead_rows',
    help: 'Dead rows that wait for VACUUM, as PostgreSQL estimates them',
    labelNames: ['table'],
});

export const dbConnections = new Gauge({
    name: 'db_connections',
    help: 'Connections of all programs to PostgreSQL (used) and its max_connections (max)',
    labelNames: ['state'],
});

export const telegramUpdates = new Histogram({
    name: 'telegram_update_duration_seconds',
    help: 'Time to handle an update from Telegram, with the wait for other updates of the chat',
    labelNames: ['result'],
});

export const telegramLimited = new Counter({
    name: 'telegram_updates_limited_total',
    help: 'Updates that were not handled because the user sent too many',
});

export const telegramMessages = new Counter({
    name: 'telegram_messages_total',
    help: 'Messages the bot tried to send by itself. A failed message is tried again and counted again',
    labelNames: ['result'],
});

// Start at 0: Prometheus cannot see the first failure as an increase if the series begins with it.
for (const result of ['done', 'repeated', 'failed']) telegramUpdates.zero({ result });
for (const result of ['sent', 'blocked', 'refused', 'failed']) telegramMessages.inc({ result }, 0);

export { register };
