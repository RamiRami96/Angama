import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { CacheService } from '../cache/cache.service.js';
import { PrismaService } from './prisma.service.js';
import { ReplicaService } from './replica.service.js';
import { isUnavailable } from './unavailable.js';

const MAX_LAG_MS = 2000; // must stay well below CHANGED_SECONDS in cache.service.ts

// Sends a read to the replica when a slightly old answer is fine, and to the primary otherwise.
@Injectable()
export class ReadService implements OnModuleInit, OnApplicationShutdown {
    private readonly logger = new Logger(ReadService.name);
    private usable = false;
    private timer?: NodeJS.Timeout;
    private notReplayed: { at: number; lsn: number }[] = [];

    constructor(
        private readonly primary: PrismaService,
        private readonly replica: ReplicaService,
        private readonly cache: CacheService,
    ) {}

    async onModuleInit() {
        if (!this.replica.enabled) return;

        await this.check();
        this.timer = setInterval(() => void this.check(), 1000);
    }

    onApplicationShutdown() {
        clearInterval(this.timer);
    }

    // key: what the answer depends on, a user id or a cache group. If it changed a moment ago, the primary answers.
    async read<T>(key: string, work: (db: PrismaService) => Promise<T>): Promise<T> {
        if (!this.usable || await this.cache.changedRecently(key)) return work(this.primary);

        try {
            return await work(this.replica);
        } catch (error) {
            if (isUnavailable(error)) throw error; // a slow query would only load the primary too

            return work(this.primary);
        }
    }

    // The lag is the age of the oldest write we know of that the replica does not have yet.
    async check() {
        let lag = Infinity;

        try {
            const [{ written }] = await this.primary.$queryRaw<{ written: number }[]>`
                SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), '0/0')::float8 AS written
            `;
            const [{ standby, replayed }] = await this.replica.$queryRaw<{ standby: boolean; replayed: number }[]>`
                SELECT pg_is_in_recovery() AS standby, pg_wal_lsn_diff(pg_last_wal_replay_lsn(), '0/0')::float8 AS replayed
            `;

            this.notReplayed.push({ at: Date.now(), lsn: written });
            this.notReplayed = this.notReplayed.filter(({ lsn }) => lsn > replayed);

            if (standby) lag = this.notReplayed.length ? Date.now() - this.notReplayed[0].at : 0;
        } catch {
            // one of them does not answer: do not use the replica
        }

        const usable = lag < MAX_LAG_MS;

        if (usable !== this.usable) this.logger.warn(usable ? 'Reading from the replica' : 'The replica is late or down, reading from the primary');

        this.usable = usable;
    }
}
