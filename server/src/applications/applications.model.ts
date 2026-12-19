export type RequestRow = {
    id: string;
    clubId: string;
    message: string;
    userId: string;
    userName: string;
    interests: string[];
}

export type RequestsPage = {
    items: (Omit<RequestRow, 'userId' | 'userName' | 'interests'> & {
        user: { id: string; name: string; interests: string[] };
    })[];
    nextPage: number | null;
    total: number;
};
