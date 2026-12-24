import { Query } from '@nestjs/cqrs';
import type { RequestsPage } from '../applications.model.js';

export class FindRequestsQuery extends Query<RequestsPage> {
    constructor(
        public readonly clubId: string,
        public readonly userId: string,
        public readonly cursor: string | undefined,
    ) {
        super();
    }
}
