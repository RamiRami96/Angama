import { Command } from '@nestjs/cqrs';

export const MESSAGE_MAX = 500;

export class ApplyToClubCommand extends Command<void> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
        public readonly message: string,
    ) {
        super();
    }
}
