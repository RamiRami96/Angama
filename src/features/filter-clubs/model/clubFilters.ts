import type { ClubFilters, ClubType } from '@/shared/api';

export type Segment = 'all' | ClubType;
export type ToggleKey = 'week' | 'online' | 'english' | 'freeSeats';

export type FilterState = { search: string; segment: Segment; active: ToggleKey[] };

export const initialFilterState: FilterState = { search: '', segment: 'all', active: [] };

export const SEGMENTS: { value: Segment; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'speaking', label: 'Speaking' },
  { value: 'game', label: 'Social games' },
];

export const TOGGLES: { key: ToggleKey; label: string }[] = [
  { key: 'week', label: 'This week' },
  { key: 'online', label: 'Online' },
  { key: 'english', label: 'English' },
  { key: 'freeSeats', label: 'Free seats' },
];

export function buildClubFilters(state: FilterState): ClubFilters {
  const has = (key: ToggleKey) => state.active.includes(key) || undefined;
  return {
    type: state.segment === 'all' ? undefined : state.segment,
    q: state.search.trim() || undefined,
    week: has('week'),
    online: has('online'),
    freeSeats: has('freeSeats'),
    language: state.active.includes('english') ? 'English' : undefined,
  };
}
