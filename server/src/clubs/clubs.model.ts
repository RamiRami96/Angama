import { Club } from "../generated/prisma/client.js";

export type ClubRow = Club & {
    organizerId: string;
    organizerName: string;
    myStatus: string;
}

export type ClubListItem = Omit<ClubRow, 'organizerId' | 'organizerName'> & {
    organizer: { id: string; name: string };
}

export type ClubsPage = {
    items: ClubListItem[];
    nextCursor: string | null;
}
