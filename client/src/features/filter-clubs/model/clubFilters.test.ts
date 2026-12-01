import { buildClubFilters, initialFilterState } from './clubFilters';

describe('buildClubFilters', () => {
  it('returns no filters for the initial state', () => {
    expect(buildClubFilters(initialFilterState)).toEqual({
      type: undefined,
      q: undefined,
      week: undefined,
      online: undefined,
      freeSeats: undefined,
      language: undefined,
    });
  });

  it('maps the segment, trimmed search and chips', () => {
    const filters = buildClubFilters({ search: '  mafia ', segment: 'game', active: ['online', 'english', 'week'] });
    expect(filters).toMatchObject({ type: 'game', q: 'mafia', online: true, week: true, language: 'English' });
    expect(filters.freeSeats).toBeUndefined();
  });
});
