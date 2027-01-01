import { Command } from '@nestjs/cqrs';

export class LeaveClubCommand extends Command<void> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
    ) {
        super();
    }
}
