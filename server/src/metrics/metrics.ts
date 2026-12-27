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

export { register };
