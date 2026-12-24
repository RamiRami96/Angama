import { useInfiniteQuery } from '@tanstack/react-query';
import { getJoinRequests } from '@/shared/api';
import { requestKeys } from './keys';

export function useJoinRequests(clubId: string | null) {
  return useInfiniteQuery({
    queryKey: requestKeys.list(clubId ?? 'none'),
    queryFn: ({ pageParam }) => getJoinRequests(clubId as string, pageParam),
    enabled: clubId !== null,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => ({
      items: data.pages.flatMap((p) => p.items),
      total: data.pages[0]?.total ?? 0,
    }),
  });
}
