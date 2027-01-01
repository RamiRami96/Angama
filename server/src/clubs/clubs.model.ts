import { Club } from "../generated/prisma/client.js";

export type ClubRow = Omit<Club, 'hostId' | 'level' | 'createdAt'> & {
    seatsTaken: number;
    organizerId: string;
    organizerName: string;
    myStatus: string;
}

export type ClubListItem = Omit<ClubRow, 'organizerId' | 'organizerName'> & {
    organizer: { id: string; name: string };
}

// One club, opened by a user.
export type ClubDetails = ClubListItem & { interests: string[] };

export type ClubsPage = {
    items: ClubListItem[];
    nextCursor: string | null;
}

export type SharedClubsPage = {
    items: Omit<ClubListItem, 'myStatus'>[];
    nextCursor: string | null;
}
