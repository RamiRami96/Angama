import { Module } from '@nestjs/common';
import { ClubsController } from './clubs.controller.js';
import { CommandHandlers } from './commands/index.js';
import { QueryHandlers } from './queries/index.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [ClubsController],
  providers: [...CommandHandlers, ...QueryHandlers],
})
export class ClubsModule {}
