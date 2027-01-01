export type ClubFiltersDto = {
    type?: 'speaking' | 'game';
    search?: string; // any part of the title, the place or the organizer name, and whole English words (in any form) of the title and the description
    online?: 'true';
    week?: 'true'; // starts within 7 days
    freeSeats?: 'true';
    language?: string;
    date?: string; // YYYY-MM-DD
    cursor?: string; // nextCursor of the previous page
};
