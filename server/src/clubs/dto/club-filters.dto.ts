export type ClubFiltersDto = {
    type?: 'speaking' | 'game';
    search?: string;
    online?: 'true';
    week?: 'true';
    freeSeats?: 'true';
    language?: string;
    interestIds?: number[];
    cursor?: string;
};
