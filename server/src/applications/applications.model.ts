export type RequestRow = {
    id: string;
    clubId: string;
    message: string;
    userId: string;
    userName: string;
    interests: string[];
    appliedAt: Date;
}

export type RequestsPage = {
    items: (Omit<RequestRow, 'userId' | 'userName' | 'interests' | 'appliedAt'> & {
        user: { id: string; name: string; interests: string[] };
    })[];
    nextCursor: string | null;
    total: number;
};

// Somebody who is coming, as the host sees them. The id is the one of the request.
export type Member = { id: string; name: string; city: string };
