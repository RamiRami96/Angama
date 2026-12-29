import { ClubRow } from "../clubs/clubs.model.js";

export type MeRow = {
    id: string;
    name: string;
    email: string | null;
    city: string;
    avatarUrl: string | null;
    interests: string[];
    hostedClubId: string | null;
    role: string;
    emailVerified: boolean;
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

export type AvatarFile = {
    buffer: Buffer;
    mimetype: string;
    size: number;
}