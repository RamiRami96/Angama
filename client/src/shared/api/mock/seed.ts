import type { Club, JoinRequest, User } from '../types';

export type DbClub = Omit<Club, 'myStatus'>;

function inDays(days: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const hosts = {
  aigerim: { id: 'u-aigerim', name: 'Aigerim' },
  dias: { id: 'u-dias', name: 'Dias' },
  madina: { id: 'u-madina', name: 'Madina' },
  timur: { id: 'u-timur', name: 'Timur' },
};

const base = { durationMin: 90, language: 'English', level: 'All levels' };

export const demoUser: User = {
  id: 'u-demo',
  name: 'Aidar Nurlan',
  email: 'aidar@example.com',
  city: 'Almaty',
  avatarUrl: null,
  interests: ['English', 'Debate', 'Mafia'],
  role: 'user',
  hostedClubId: null,
};
export const demoPassword = 'password123';

export const organizerUser: User = {
  id: 'u-org',
  name: 'Mira Host',
  email: 'mira@example.com',
  city: 'Almaty',
  avatarUrl: null,
  interests: ['English', 'Storytelling'],
  role: 'organizer',
  hostedClubId: 'c9',
};

const main: DbClub[] = [
  { ...base, id: 'c9', type: 'speaking', title: 'Speaking Practice Circle', description: 'A friendly weekly circle for speaking practice. Short topics, kind feedback, tea after.', startsAt: inDays(4, 19), place: 'Almaty', seatsTotal: 10, seatsTaken: 6, interests: ['English', 'Storytelling'], organizer: { id: 'u-org', name: 'Mira Host' } },
  { ...base, id: 'c1', type: 'speaking', title: 'Thursday Talk: Everyday English', description: 'Relaxed small talk practice in small groups. We pick a topic, speak in turns and share feedback. Come as you are.', startsAt: inDays(1, 19), place: 'Almaty', seatsTotal: 10, seatsTaken: 6, interests: ['English', 'Public speaking', 'Storytelling'], organizer: hosts.aigerim },
  { ...base, id: 'c2', type: 'game', title: 'Mafia Night for Beginners', description: 'We explain the rules, play three short rounds and swap roles. No experience needed.', startsAt: inDays(2, 20), place: 'Almaty', level: 'Beginner', seatsTotal: 12, seatsTaken: 10, interests: ['Mafia', 'Board games'], organizer: hosts.dias },
  { ...base, id: 'c3', type: 'speaking', title: 'Public Speaking Lab', description: 'Prepare a 3 minute talk and get calm, useful feedback from the group.', startsAt: inDays(3, 11), place: 'Online', level: 'Advanced', seatsTotal: 12, seatsTaken: 4, interests: ['Public speaking', 'Debate'], organizer: hosts.madina },
  { ...base, id: 'c4', type: 'game', title: 'Werewolf and Tea', description: 'A cozy evening of Werewolf with tea and snacks.', startsAt: inDays(4, 18, 30), place: 'Online', seatsTotal: 10, seatsTaken: 10, interests: ['Mafia', 'Psychology'], organizer: hosts.timur },
  { ...base, id: 'c5', type: 'speaking', title: 'Debate Club Basics', description: 'Learn how to build and challenge an argument. Short rounds, friendly tone.', startsAt: inDays(8, 18), place: 'Almaty', seatsTotal: 14, seatsTaken: 5, interests: ['Debate', 'English'], organizer: hosts.aigerim },
  { ...base, id: 'c6', type: 'game', title: 'Board Game Saturday', description: 'Bring a friend and try new board games. We teach every game.', startsAt: inDays(5, 15), place: 'Astana', level: 'Beginner', seatsTotal: 16, seatsTaken: 15, interests: ['Board games'], organizer: hosts.dias },
  { ...base, id: 'c7', type: 'speaking', title: 'Storytelling Circle', description: 'Tell a true story in five minutes. Listen, react, repeat.', startsAt: inDays(10, 19), place: 'Online', language: 'Russian', seatsTotal: 8, seatsTaken: 2, interests: ['Storytelling', 'Book club'], organizer: hosts.madina },
  { ...base, id: 'c8', type: 'speaking', title: 'Psychology and Chat', description: 'Pick a psychology idea and talk about how it shows up in daily life.', startsAt: inDays(6, 17), place: 'Almaty', seatsTotal: 10, seatsTaken: 3, interests: ['Psychology', 'English'], organizer: hosts.timur },
];

const filler: DbClub[] = Array.from({ length: 10 }, (_, i) => ({
  ...base,
  id: `g${i + 1}`,
  type: i % 2 === 0 ? 'speaking' : 'game',
  title: `Weekend Meetup ${i + 1}`,
  description: 'A regular weekend meetup with the community.',
  startsAt: inDays(12 + i, 12 + (i % 6)),
  place: i % 3 === 0 ? 'Online' : 'Almaty',
  seatsTotal: 12,
  seatsTaken: 5,
  interests: ['English'],
  organizer: hosts.aigerim,
}));

export const seedClubs: DbClub[] = [...main, ...filler];

export const seedRelations: Record<string, 'pending' | 'approved' | 'declined'> = {
  c1: 'pending',
  c2: 'approved',
  c3: 'approved',
  c4: 'declined',
  ...Object.fromEntries(filler.map((c) => [c.id, 'approved' as const])),
};

const guests = [
  ['u-r1', 'Dana Serik', ['English', 'Debate'], 'I want to practice speaking before a job interview.'],
  ['u-r2', 'Ruslan Omar', ['Mafia', 'Board games'], 'Love social games. I can bring a friend.'],
  ['u-r3', 'Alina Kair', ['Storytelling', 'Book club'], 'First time in a club like this. Excited!'],
  ['u-r4', 'Marat Bek', ['Public speaking'], ''],
  ['u-r5', 'Zhanna Tole', ['Psychology', 'English'], 'A friend told me about your club.'],
] as const;

const moreNames = ['Aibek', 'Sofia', 'Nurzhan', 'Kamila', 'Yerlan', 'Laura', 'Bakyt'];

const generated = moreNames.map((name, i) => [
  `u-g${i}`,
  `${name} ${['K.', 'S.', 'T.'][i % 3]}`,
  [['English'], ['Debate', 'Mafia'], ['Board games']][i % 3],
  i % 2 === 0 ? 'Hi! I would love to join your club.' : '',
] as const);

export function seedRequestsFor(clubId: string): JoinRequest[] {
  return [...guests, ...generated].map(([id, name, interests, message]) => ({
    id: `r-${clubId}-${id}`,
    clubId,
    message,
    user: { id, name, interests: [...interests] },
  }));
}
