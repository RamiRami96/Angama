import { Query } from '@nestjs/cqrs';
import type { ClubDetails } from '../clubs.model.js';

export class FindClubQuery extends Query<ClubDetails> {
    constructor(
        public readonly id: string,
        public readonly userId: string,
    ) {
        super();
    }
}
