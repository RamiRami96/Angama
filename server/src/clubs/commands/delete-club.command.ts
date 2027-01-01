import { Command } from '@nestjs/cqrs';

export class DeleteClubCommand extends Command<void> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
    ) {
        super();
    }
}
