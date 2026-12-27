import { Global, Module } from '@nestjs/common';
import { PrismaModule } from './prisma.module.js';
import { ReadService } from './read.service.js';
import { ReplicaService } from './replica.service.js';

@Global()
@Module({
    imports: [PrismaModule],
    providers: [ReplicaService, ReadService],
    exports: [ReadService],
})
export class ReadModule {}
