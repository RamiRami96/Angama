import { Module } from '@nestjs/common';
import { MeController } from './me.controller.js';
import { MeService } from './me.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PushModule } from '../push/push.module.js';
import { StorageService } from '../storage/storage.service.js';

@Module({
  imports: [PrismaModule, PushModule],
  controllers: [MeController],
  providers: [MeService, StorageService],
  exports: [MeService],
})
export class MeModule {}
