import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, leaveClub } from '@/shared/api';
import { applicationKeys } from '@/entities/application';
import { clubKeys } from '@/entities/club';
import { useToast } from '@/shared/ui';

export function useLeaveClub(clubId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: clubKeys.detail(clubId) });
    queryClient.invalidateQueries({ queryKey: clubKeys.going() });
    queryClient.invalidateQueries({ queryKey: applicationKeys.mine() });
  };

  const mutation = useMutation({
    mutationFn: () => leaveClub(clubId),
    onSuccess: () => {
      refresh();
      toast.show({ kind: 'info', title: 'You left the club', message: 'You can apply again any time.' });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 404) {
        refresh();
        toast.show({ kind: 'error', title: "Couldn't leave the club", message: error.message });
        return;
      }
      toast.show({
        kind: 'error',
        title: "Couldn't leave the club",
        message: 'Check your connection and try again.',
        action: { label: 'Retry', onPress: () => mutation.mutate() },
      });
    },
  });

  return mutation;
}
