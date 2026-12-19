import { Command } from '@nestjs/cqrs';
import type { Club } from '../../generated/prisma/client.js';

export class DeleteClubCommand extends Command<Club> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
    ) {
        super();
    }
}
