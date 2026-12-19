import { Query } from '@nestjs/cqrs';
import type { ClubListItem } from '../clubs.model.js';

export class FindClubQuery extends Query<ClubListItem> {
    constructor(
        public readonly id: string,
        public readonly userId: string,
    ) {
        super();
    }
}
