import { Query } from '@nestjs/cqrs';
import type { ClubStats } from '../clubs.model.js';

export class FindClubStatsQuery extends Query<ClubStats> {
    constructor(
        public readonly id: string,
        public readonly userId: string,
    ) {
        super();
    }
}
