import { useMemo, useState } from 'react';
import { toggleItem, useDebouncedValue } from '@/shared/lib';
import { buildClubFilters, initialFilterState, type Segment, type ToggleKey } from './clubFilters';

const SEARCH_DEBOUNCE_MS = 300;

export function useClubFilters() {
  const [state, setState] = useState(initialFilterState);
  const search = useDebouncedValue(state.search, SEARCH_DEBOUNCE_MS);

  const filters = useMemo(
    () => buildClubFilters({ ...state, search }),
    [state.segment, state.active, search],
  );

  return {
    state,
    filters,
    setSearch: (value: string) => setState((s) => ({ ...s, search: value })),
    setSegment: (segment: Segment) => setState((s) => ({ ...s, segment })),
    toggle: (key: ToggleKey) => setState((s) => ({ ...s, active: toggleItem(s.active, key) })),
    reset: () => setState(initialFilterState),
  };
}

export type ClubFilterControls = ReturnType<typeof useClubFilters>;
