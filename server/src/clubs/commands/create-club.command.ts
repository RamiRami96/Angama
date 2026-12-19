import { Command } from '@nestjs/cqrs';
import type { CreateClubDto } from '../dto/create-club.dto.js';

export class CreateClubCommand extends Command<string> {
    constructor(
        public readonly userId: string,
        public readonly dto: CreateClubDto,
    ) {
        super();
    }
}
