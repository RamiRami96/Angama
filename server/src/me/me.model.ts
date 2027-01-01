import { ClubRow } from "../clubs/clubs.model.js";

export type MeRow = {
    id: string;
    name: string;
    city: string;
    interests: string[];
    hostedClubId: string | null;
}

export type ApplicationRow = ClubRow & {
    applicationId: string;
    status: string;
    message: string;
}

export type NotificationRow = {
    id: string;
    type: string;
    data: { requestId: string; clubId: string; clubTitle: string };
    read: boolean;
    createdAt: Date;
}
