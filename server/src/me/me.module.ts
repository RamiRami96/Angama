import { Module } from '@nestjs/common';
import { MeService } from './me.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  providers: [MeService],
  exports: [MeService],
})
export class MeModule {}
