import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ClubsModule } from './clubs/clubs.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { MeModule } from './me/me.module.js';

@Module({
  imports: [ConfigModule.forRoot(), ClubsModule, PrismaModule, AuthModule, ApplicationsModule, MeModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
