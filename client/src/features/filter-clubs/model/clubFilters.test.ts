import { buildClubFilters, initialFilterState } from './clubFilters';

describe('buildClubFilters', () => {
  it('returns no filters for the initial state', () => {
    expect(buildClubFilters(initialFilterState)).toEqual({
      q: undefined,
      week: undefined,
      online: undefined,
      freeSeats: undefined,
      language: undefined,
    });
  });

  it('maps the trimmed search and chips', () => {
    const filters = buildClubFilters({ search: '  debate ', active: ['online', 'english', 'week'] });
    expect(filters).toMatchObject({ q: 'debate', online: true, week: true, language: 'English' });
    expect(filters.freeSeats).toBeUndefined();
  });
});
