import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

// A read-only copy of the database. Do not use it directly: ReadService knows when it is safe.
@Injectable()
export class ReplicaService extends PrismaService {
    readonly enabled = Boolean(process.env.DATABASE_REPLICA_URL);

    constructor() {
        super(process.env.DATABASE_REPLICA_URL);
    }
}
