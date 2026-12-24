import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getClubs, type ClubFilters } from '@/shared/api';
import { clubKeys } from './keys';

export function useClubs(filters: ClubFilters) {
  return useInfiniteQuery({
    queryKey: clubKeys.list(filters),
    queryFn: ({ pageParam }) => getClubs(filters, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => data.pages.flatMap((p) => p.items),
    placeholderData: keepPreviousData,
  });
}
