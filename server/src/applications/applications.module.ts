import { Module } from '@nestjs/common';
import { ApplicationsController } from './applications.controller.js';
import { CommandHandlers } from './commands/index.js';
import { QueryHandlers } from './queries/index.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [PrismaModule],
  controllers: [ApplicationsController],
  providers: [...CommandHandlers, ...QueryHandlers],
})
export class ApplicationsModule {}
