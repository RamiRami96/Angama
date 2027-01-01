import { Command } from '@nestjs/cqrs';

export class WithdrawApplicationCommand extends Command<void> {
    constructor(
        public readonly applicationId: string,
        public readonly userId: string,
    ) {
        super();
    }
}
