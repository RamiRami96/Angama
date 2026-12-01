import type { ClubFilters } from '@/shared/api';

export const clubKeys = {
  all: () => ['clubs'] as const,
  list: (filters: ClubFilters) => ['clubs', 'list', filters] as const,
  detail: (id: string) => ['clubs', 'detail', id] as const,
  going: () => ['clubs', 'going'] as const,
};
