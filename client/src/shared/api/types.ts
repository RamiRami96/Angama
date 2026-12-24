export type Role = 'user' | 'organizer';
export type ClubType = 'speaking' | 'game';
export type MyStatus = 'none' | 'pending' | 'approved' | 'declined' | 'host';
export type ReviewStatus = 'approved' | 'declined';

export type User = {
  id: string;
  name: string;
  email: string;
  city: string;
  avatarUrl: string | null;
  interests: string[];
  role: Role;
  hostedClubId: string | null;
};

export type Club = {
  id: string;
  type: ClubType;
  title: string;
  description: string;
  startsAt: string;
  durationMin: number;
  place: string;
  language: string;
  level: string;
  seatsTotal: number;
  seatsTaken: number;
  interests: string[];
  organizer: { id: string; name: string };
  myStatus: MyStatus;
};

export type Application = {
  id: string;
  status: 'pending' | 'approved' | 'declined';
  message: string;
  club: Club;
};

export type JoinRequest = {
  id: string;
  clubId: string;
  message: string;
  user: Pick<User, 'id' | 'name' | 'interests'>;
};

export type NotificationType = 'request_received' | 'request_approved' | 'request_declined';

export type AppNotification = {
  id: string;
  type: NotificationType;
  data: { requestId: string; clubId: string; clubTitle: string };
  read: boolean;
  createdAt: string;
};

export type Notifications = { items: AppNotification[]; unread: number };

export type CursorPage<T> = { items: T[]; nextCursor: string | null };

export type Page<T> = CursorPage<T> & { total: number };

export type AuthResponse = { token: string; user: User };
export type LoginInput = { email: string; password: string };
export type RegisterInput = LoginInput & { name: string; interests: string[] };
export type UpdateProfileInput = Pick<User, 'name' | 'email' | 'city' | 'interests'>;

export type ClubFilters = {
  type?: ClubType;
  q?: string;
  online?: boolean;
  week?: boolean;
  freeSeats?: boolean;
  language?: string;
};

export type CreateClubInput = {
  title: string;
  type: ClubType;
  description: string;
  startsAt: string;
  durationMin: number;
  seatsTotal: number;
  language: string;
  place: string;
  interests: string[];
};
