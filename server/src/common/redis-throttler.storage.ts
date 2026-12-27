import { Injectable } from '@nestjs/common';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import { CacheService } from '../cache/cache.service.js';

// All servers count in Redis, so the limit is the same however many servers run.
// A window starts with the first request and ends after its ttl.
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
    private readonly memory = new ThrottlerStorageService();

    constructor(private readonly cache: CacheService) {}

    async increment(...args: Parameters<ThrottlerStorage['increment']>): ReturnType<ThrottlerStorage['increment']> {
        const [key, ttl, limit, , name] = args;

        try {
            const { count, msLeft } = await this.cache.count(`throttle:${name}:${key}`, ttl);
            const secondsLeft = Math.ceil(msLeft / 1000);
            const isBlocked = count > limit;

            return { totalHits: count, timeToExpire: secondsLeft, isBlocked, timeToBlockExpire: isBlocked ? secondsLeft : 0 };
        } catch {
            return this.memory.increment(...args); // Redis is down: each server limits on its own
        }
    }
}
