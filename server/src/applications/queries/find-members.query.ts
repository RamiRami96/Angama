import { Query } from '@nestjs/cqrs';
import type { Member } from '../applications.model.js';

export class FindMembersQuery extends Query<Member[]> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
    ) {
        super();
    }
}
