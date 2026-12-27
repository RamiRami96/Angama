import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, applyToClub, withdrawApplication } from '@/shared/api';
import { applicationKeys } from '@/entities/application';
import { clubKeys } from '@/entities/club';
import { useToast } from '@/shared/ui';

type Input = { applicationId: string; clubId: string; message: string };

export function useWithdrawApplication() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const refresh = (clubId: string) => {
    queryClient.invalidateQueries({ queryKey: applicationKeys.mine() });
    queryClient.invalidateQueries({ queryKey: clubKeys.detail(clubId) });
  };

  const undo = async ({ clubId, message }: Input) => {
    try {
      await applyToClub(clubId, message);
    } catch {
      toast.show({ kind: 'error', title: "Couldn't undo", message: 'Apply again from the club page.' });
    }
    refresh(clubId);
  };

  const mutation = useMutation({
    mutationFn: ({ applicationId }: Input) => withdrawApplication(applicationId),
    onSuccess: (_data, input) => {
      refresh(input.clubId);
      toast.show({
        kind: 'info',
        title: 'Application withdrawn',
        message: 'You can apply again any time.',
        action: { label: 'Undo', onPress: () => undo(input) },
      });
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.status === 404) {
        refresh(input.clubId);
        queryClient.invalidateQueries({ queryKey: clubKeys.going() });
        toast.show({ kind: 'error', title: "Couldn't withdraw", message: 'This application is no longer pending.' });
        return;
      }
      toast.show({
        kind: 'error',
        title: "Couldn't withdraw",
        message: 'Check your connection and try again.',
        action: { label: 'Retry', onPress: () => mutation.mutate(input) },
      });
    },
  });

  return mutation;
}
