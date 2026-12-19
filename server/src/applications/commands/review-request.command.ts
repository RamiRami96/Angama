import { Command } from '@nestjs/cqrs';
import type { Application } from '../../generated/prisma/client.js';

export class ReviewRequestCommand extends Command<Application> {
    constructor(
        public readonly requestId: string,
        public readonly userId: string,
        public readonly status: 'approved' | 'declined',
    ) {
        super();
    }
}
