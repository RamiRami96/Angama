import { Command } from '@nestjs/cqrs';

export class RemoveMemberCommand extends Command<void> {
    constructor(
        public readonly requestId: string,
        public readonly userId: string, // the host
    ) {
        super();
    }
}
