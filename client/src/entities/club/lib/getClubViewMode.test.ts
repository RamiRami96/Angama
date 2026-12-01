import type { Club } from '@/shared/api';
import { getClubViewMode } from './getClubViewMode';

const club = {
  id: 'c1',
  organizer: { id: 'u-host', name: 'Host' },
  myStatus: 'none',
} as Club;

describe('getClubViewMode', () => {
  it('is guest for someone who is not in the club', () => {
    expect(getClubViewMode(club, { id: 'u1' })).toBe('guest');
  });

  it('is guest while the application is pending or declined', () => {
    expect(getClubViewMode({ ...club, myStatus: 'pending' }, { id: 'u1' })).toBe('guest');
    expect(getClubViewMode({ ...club, myStatus: 'declined' }, { id: 'u1' })).toBe('guest');
  });

  it('is going when the application is approved', () => {
    expect(getClubViewMode({ ...club, myStatus: 'approved' }, { id: 'u1' })).toBe('going');
  });

  it('is host when myStatus is host', () => {
    expect(getClubViewMode({ ...club, myStatus: 'host' }, { id: 'u1' })).toBe('host');
  });

  it('is host when the user is the organizer', () => {
    expect(getClubViewMode(club, { id: 'u-host' })).toBe('host');
  });

  it('is guest while the user is not loaded', () => {
    expect(getClubViewMode(club)).toBe('guest');
  });
});
