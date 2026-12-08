import { Club } from "../generated/prisma/client.js";

export type ClubRow = Club & {
    organizerId: string;
    organizerName: string;
    myStatus: string;
}