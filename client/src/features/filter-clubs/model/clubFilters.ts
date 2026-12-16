import type { ClubFilters } from '@/shared/api';

export type ToggleKey = 'week' | 'online' | 'english' | 'freeSeats';

export type FilterState = { search: string; active: ToggleKey[] };

export const initialFilterState: FilterState = { search: '', active: [] };

export const TOGGLES: { key: ToggleKey; label: string }[] = [
  { key: 'week', label: 'This week' },
  { key: 'online', label: 'Online' },
  { key: 'english', label: 'English' },
  { key: 'freeSeats', label: 'Free seats' },
];

export function buildClubFilters(state: FilterState): ClubFilters {
  const has = (key: ToggleKey) => state.active.includes(key) || undefined;
  return {
    q: state.search.trim() || undefined,
    week: has('week'),
    online: has('online'),
    freeSeats: has('freeSeats'),
    language: state.active.includes('english') ? 'English' : undefined,
  };
}
