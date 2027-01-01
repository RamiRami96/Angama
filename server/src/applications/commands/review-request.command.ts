import { Command } from '@nestjs/cqrs';

export class ReviewRequestCommand extends Command<void> {
    constructor(
        public readonly requestId: string,
        public readonly userId: string,
        public readonly status: 'approved' | 'declined',
    ) {
        super();
    }
}
