import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { cacheLookups } from '../metrics/metrics.js';

export const CLUBS_CACHE = 'clubs';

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
        await this.redis.incr(`${group}:version`).catch(() => undefined);
    }

    publish(channel: string, message: string) {
        return this.redis.publish(channel, message);
    }

    async subscribe(channel: string, onMessage: (message: string) => void) {
        this.subscriber ??= new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
        this.subscriber.on('error', (error) => this.logger.warn(`Redis subscriber: ${error.message}`));
        this.subscriber.on('message', (_channel, message) => onMessage(message));

        await this.subscriber.subscribe(channel);
    }

    onApplicationShutdown() {
        this.redis.disconnect();
        this.subscriber?.disconnect();
    }
}
