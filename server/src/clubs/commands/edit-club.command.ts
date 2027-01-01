import { Command } from '@nestjs/cqrs';
import type { CreateClubDto } from '../dto/create-club.dto.js';

type ClubChanges = Partial<CreateClubDto>;

export class EditClubCommand extends Command<void> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
        public readonly changes: ClubChanges,
    ) {
        super();
    }
}
