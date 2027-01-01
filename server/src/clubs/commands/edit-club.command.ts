import { Command } from '@nestjs/cqrs';
import type { CreateClubDto } from '../dto/create-club.dto.js';

// Only what the host wants to change.
export type ClubChanges = Partial<Omit<CreateClubDto, 'interests'>>;

export class EditClubCommand extends Command<void> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
        public readonly changes: ClubChanges,
    ) {
        super();
    }
}
