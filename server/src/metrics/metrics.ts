import { collectDefaultMetrics, Counter, Histogram, register } from '@prometheus-io/client';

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

export { register };
