import { useMutation, useQueryClient } from '@tanstack/react-query';
import { leaveClub } from '@/shared/api';
import { applicationKeys } from '@/entities/application';
import { clubKeys } from '@/entities/club';
import { useToast } from '@/shared/ui';

export function useLeaveClub(clubId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: () => leaveClub(clubId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clubKeys.detail(clubId) });
      queryClient.invalidateQueries({ queryKey: clubKeys.going() });
      queryClient.invalidateQueries({ queryKey: applicationKeys.mine() });
      toast.show({ kind: 'info', title: 'You left the club', message: 'You can apply again any time.' });
    },
    onError: () => {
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
