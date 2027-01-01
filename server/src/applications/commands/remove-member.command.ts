import { Command } from '@nestjs/cqrs';
import type { Application } from '../../generated/prisma/client.js';

export class RemoveMemberCommand extends Command<Application> {
    constructor(
        public readonly requestId: string,
        public readonly userId: string, // the host
    ) {
        super();
    }
}
