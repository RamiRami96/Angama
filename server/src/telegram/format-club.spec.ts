import type { ClubDetails } from '../clubs/clubs.model.js';
import { formatClub, formatDate } from './format-club.js';

const club = {
  id: 'c1', type: 'speaking', title: 'Zebra', description: 'Practice English together',
  startsAt: new Date('2030-01-15T18:00:00.000Z'), durationMin: 90, place: 'Online', language: 'English',
  seatsTotal: 5, seatsTaken: 2, myStatus: 'none', interests: ['English', 'Debate'], organizer: { id: 'u1', name: 'Dana' },
} as unknown as ClubDetails;

describe('formatClub', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('shows everything a user needs to choose', () => {
    expect(formatClub(club)).toBe([
      'Zebra', '',
      'Speaking club · English',
      'Interests: English, Debate',
      'Tue 15 Jan 2030, 23:00 (Almaty time) · 90 min',
      'Place: Online',
      'Organizer: Dana',
      'Free seats: 3 of 5', '',
      'Practice English together',
    ].join('\n'));
  });

  it('leaves out the interests of a club that has none yet', () => {
    expect(formatClub({ ...club, interests: [] })).not.toContain('Interests');
  });

  it('names a game and a full club', () => {
    const text = formatClub({ ...club, type: 'game', seatsTaken: 5 });

    expect(text).toContain('Game · English');
    expect(text).toContain('No free seats');
  });

  it('keeps the message below the limit of Telegram, without breaking an emoji', () => {
    const long = '😀'.repeat(5000);
    const text = formatClub({ ...club, title: long, description: long, place: long, language: long, organizer: { id: 'u1', name: long } });

    expect(text.length).toBeLessThan(4096);
    expect(text).not.toMatch(/\p{Surrogate}/u); // half of an emoji
    expect(text).toContain('😀…');
  });
});

describe('formatDate', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('leaves out the current year', () => {
    const date = new Date(Date.UTC(new Date().getUTCFullYear(), 5, 15, 12));

    expect(formatDate(date)).toMatch(/^\w{3} 15 Jun, 17:00 \(Almaty time\)$/);
  });

  it('uses the zone from the settings', () => {
    vi.stubEnv('TELEGRAM_TIME_ZONE', 'America/New_York');

    expect(formatDate(new Date('2030-01-15T03:00:00.000Z'))).toBe('Mon 14 Jan 2030, 22:00 (New York time)');
  });
});
