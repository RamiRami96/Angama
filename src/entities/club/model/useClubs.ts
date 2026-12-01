import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getClubs, type ClubFilters } from '@/shared/api';
import { clubKeys } from './keys';

export function useClubs(filters: ClubFilters) {
  return useQuery({
    queryKey: clubKeys.list(filters),
    queryFn: () => getClubs(filters),
    placeholderData: keepPreviousData,
  });
}
