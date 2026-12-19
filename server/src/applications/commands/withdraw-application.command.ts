import { Command } from '@nestjs/cqrs';
import type { Application } from '../../generated/prisma/client.js';

export class WithdrawApplicationCommand extends Command<Application> {
    constructor(
        public readonly applicationId: string,
        public readonly userId: string,
    ) {
        super();
    }
}
