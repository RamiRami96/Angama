import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { Composer } from 'grammy';
import { AlreadyReviewedException, ClubFullException, ClubOverException } from '../applications/applications.errors.js';
import { ReviewRequestCommand } from '../applications/commands/review-request.command.js';
import { RequestDetailsService } from '../applications/request-details.js';
import { answerPress, changeMessage, type BotContext } from './context.js';
import { formatRequestForHost } from './format-request.js';
import { TelegramUsers } from './telegram.users.js';
import { texts } from './texts.js';

@Injectable()
export class Review {
    constructor(
        private readonly commands: CommandBus,
        private readonly requests: RequestDetailsService,
        private readonly users: TelegramUsers,
    ) {}

    handlers() {
        const composer = new Composer<BotContext>();

        composer.chatType('private').callbackQuery(/^request:(approve|decline):([\w-]+)$/, async (ctx, next) => {
            const [, action, requestId] = ctx.match;
            const user = await this.users.find(ctx.from.id);

            if (!user) return answerPress(ctx, texts.startFirst);

            let answer: string | undefined;

            try {
                await this.commands.execute(new ReviewRequestCommand(requestId, user.id, action === 'approve' ? 'approved' : 'declined'));
            } catch (error) {
                if (error instanceof ForbiddenException) return next();

                if (error instanceof ClubFullException) answer = texts.clubFull;
                else if (error instanceof ClubOverException) answer = texts.clubOver;
                // Already reviewed also when this press runs again after Telegram failed. Both only show what is true now.
                else if (!(error instanceof AlreadyReviewedException) && !(error instanceof NotFoundException)) throw error;
            }

            const request = await this.requests.find(requestId, user.id);
            const { text, buttons } = request ? formatRequestForHost(request) : { text: texts.requestGone, buttons: undefined };

            await changeMessage(ctx, text, { reply_markup: buttons, link_preview_options: { is_disabled: true } });
            await answerPress(ctx, answer);
        });

        return composer;
    }
}
