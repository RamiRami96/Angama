import { Injectable, OnApplicationShutdown, Optional } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
    readonly pool: Pool;

    constructor(@Optional() url: string | undefined = process.env.DATABASE_URL) {
        const pool = new Pool({
            connectionString: url,
            options: '-c timezone=UTC',
            max: Number(process.env.DB_POOL_MAX ?? 10),
            connectionTimeoutMillis: 3_000,
            statement_timeout: Number(process.env.DB_STATEMENT_TIMEOUT_MS ?? 5_000),
            lock_timeout: 3_000,
            idle_in_transaction_session_timeout: 10_000,
        });

        super({ adapter: new PrismaPg(pool) });

        this.pool = pool;
    }

    async onApplicationShutdown() {
        await this.$disconnect();
        await this.pool.end();
    }
}
