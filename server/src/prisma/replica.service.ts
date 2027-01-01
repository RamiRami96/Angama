import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

@Injectable()
export class ReplicaService extends PrismaService {
    readonly enabled = Boolean(process.env.DATABASE_REPLICA_URL);

    constructor() {
        super(process.env.DATABASE_REPLICA_URL);
    }
}
