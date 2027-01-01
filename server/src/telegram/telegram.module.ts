import { Module } from '@nestjs/common';
import { MeModule } from '../me/me.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { Apply } from './apply.js';
import { EditClub } from './edit-club.js';
import { FindClubs } from './find-clubs.js';
import { Host } from './host.js';
import { HostedClub } from './hosted-club.js';
import { MyClubs } from './my-clubs.js';
import { Profile } from './profile.js';
import { Review } from './review.js';
import { SignUp } from './sign-up.js';
import { TelegramMessagesModule } from './telegram-messages.module.js';
import { TelegramBot } from './telegram.bot.js';
import { TelegramController } from './telegram.controller.js';
import { TelegramUpdates } from './telegram.updates.js';
import { TelegramUsers } from './telegram.users.js';

// Always loaded. TELEGRAM_BOT_ENABLED is checked in WebhookGuard, and the bot is created with the first update.
@Module({
    imports: [MeModule, PrismaModule, TelegramMessagesModule],
    controllers: [TelegramController],
    providers: [Apply, EditClub, FindClubs, Host, HostedClub, MyClubs, Profile, Review, SignUp, TelegramBot, TelegramUpdates, TelegramUsers],
})
export class TelegramModule {}
