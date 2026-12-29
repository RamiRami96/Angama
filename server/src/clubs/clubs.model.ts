import { Club } from "../generated/prisma/client.js";

export type ClubRow = Club & {
    seatsTaken: number;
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

export type SharedClubsPage = {
    items: Omit<ClubListItem, 'myStatus'>[];
    nextCursor: string | null;
}

export type ClubTotals = {
    total: number;
    pending: number;
    approved: number;
    declined: number;
    approvalRate: number | null;
}

export type ClubWeek = {
    week: string;
    applications: number;
    change: number;
    runningTotal: number;
}

export type ClubStats = ClubTotals & { weeks: ClubWeek[] }
