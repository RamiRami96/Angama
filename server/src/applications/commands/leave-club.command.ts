import { Command } from '@nestjs/cqrs';
import type { Application } from '../../generated/prisma/client.js';

export class LeaveClubCommand extends Command<Application> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
    ) {
        super();
    }
}
