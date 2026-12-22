import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getNotifications, readNotifications } from '@/shared/api';

const KEY = ['notifications'] as const;

export function useNotifications() {
  return useQuery({ queryKey: KEY, queryFn: getNotifications, refetchInterval: 15_000 });
}

export function useReadNotifications() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: readNotifications,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
