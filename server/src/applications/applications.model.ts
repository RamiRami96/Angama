export type RequestRow = {
    id: string;
    message: string;
    userId: string;
    userName: string;
    appliedAt: Date;
}

export type RequestsPage = {
    items: (Pick<RequestRow, 'id' | 'message'> & {
        user: { id: string; name: string };
    })[];
    nextCursor: string | null;
    total: number;
};

// Somebody who is coming, as the host sees them. The id is the one of the request.
export type Member = { id: string; name: string; city: string };
