import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { cacheLookups } from '../metrics/metrics.js';

export const CLUBS_CACHE = 'clubs';

const CHANGED_SECONDS = 5; // how long reads stay on the primary after a change

@Injectable()
export class CacheService implements OnApplicationShutdown {
    private readonly logger = new Logger(CacheService.name);

    private readonly redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', { enableOfflineQueue: false });
    private subscriber?: Redis;

    async remember<T>(group: string, key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
        let redisKey: string | null = null;

        try {
            const version = (await this.redis.get(`${group}:version`)) ?? 0;
            redisKey = `${group}:v${version}:${key}`;

            const cached = await this.redis.get(redisKey);
            if (cached !== null) {
                cacheLookups.inc({ result: 'hit' });
                return JSON.parse(cached);
            }

            cacheLookups.inc({ result: 'miss' });
        } catch (error) {
            this.logger.warn(`Redis failed: ${(error as Error).message}`);
        }

        const value = await load();

        if (redisKey) await this.redis.set(redisKey, JSON.stringify(value), 'EX', ttlSeconds).catch(() => undefined);

        return value;
    }

    async invalidate(group: string) {
        // Together, so nobody can fill the new version from a replica that does not have the change yet
        await this.redis.multi()
            .set(`changed:${group}`, 1, 'EX', CHANGED_SECONDS)
            .incr(`${group}:version`)
            .exec().catch(() => undefined);
    }

    async markChanged(key: string) {
        await this.redis.set(`changed:${key}`, 1, 'EX', CHANGED_SECONDS).catch(() => undefined);
    }

    async changedRecently(key: string) {
        return this.redis.exists(`changed:${key}`).then((count) => count > 0, () => true); // no Redis: we cannot know
    }

    // INCR and PEXPIRE in one script: a crash between them would leave a counter that never expires.
    async count(key: string, ttlMs: number) {
        const [count, msLeft] = (await this.redis.eval(
            `local count = redis.call('INCR', KEYS[1])
            if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
            return { count, redis.call('PTTL', KEYS[1]) }`,
            1, key, ttlMs,
        )) as [number, number];

        return { count, msLeft };
    }

    publish(channel: string, message: string) {
        return this.redis.publish(channel, message);
    }

    async subscribe(channel: string, onMessage: (message: string) => void) {
        // null: keep waiting for Redis. By default the subscription is given up after 20 retries and never made again.
        this.subscriber ??= new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
        this.subscriber.on('error', (error) => this.logger.warn(`Redis subscriber: ${error.message}`));
        this.subscriber.on('message', (_channel, message) => onMessage(message));

        await this.subscriber.subscribe(channel);
    }

    onApplicationShutdown() {
        this.redis.disconnect();
        this.subscriber?.disconnect();
    }
}
