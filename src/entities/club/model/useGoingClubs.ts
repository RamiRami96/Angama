import { useInfiniteQuery } from '@tanstack/react-query';
import { getGoingClubs } from '@/shared/api';
import { clubKeys } from './keys';

export function useGoingClubs() {
  return useInfiniteQuery({
    queryKey: clubKeys.going(),
    queryFn: ({ pageParam }) => getGoingClubs(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => last.nextPage ?? undefined,
    select: (data) => ({
      items: data.pages.flatMap((p) => p.items),
      total: data.pages[0]?.total ?? 0,
    }),
  });
}
