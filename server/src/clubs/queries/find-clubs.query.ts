import { Query } from '@nestjs/cqrs';
import type { ClubsPage } from '../clubs.model.js';
import type { ClubFiltersDto } from '../dto/club-filters.dto.js';

export class FindClubsQuery extends Query<ClubsPage> {
    constructor(
        public readonly filters: ClubFiltersDto,
        public readonly userId: string,
    ) {
        super();
    }
}
