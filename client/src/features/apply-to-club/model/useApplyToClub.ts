import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ApiError, applyToClub } from '@/shared/api';
import { applicationKeys } from '@/entities/application';
import { clubKeys } from '@/entities/club';
import { useToast } from '@/shared/ui';

type Input = { clubId: string; message: string };

export function useApplyToClub() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();

  const refreshClub = (clubId: string) => queryClient.invalidateQueries({ queryKey: clubKeys.detail(clubId) });

  const mutation = useMutation({
    mutationFn: ({ clubId, message }: Input) => applyToClub(clubId, message),
    onSuccess: (_data, { clubId }) => {
      refreshClub(clubId);
      queryClient.invalidateQueries({ queryKey: applicationKeys.mine() });
      toast.show({
        kind: 'success',
        title: 'Application sent',
        message: 'The organizer will review it soon.',
        action: { label: 'View', onPress: () => router.navigate('/profile') },
      });
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.status === 409) {
        refreshClub(input.clubId);
        queryClient.invalidateQueries({ queryKey: applicationKeys.mine() });
        toast.show({ kind: 'error', title: "Couldn't send application", message: error.message });
        return;
      }
      toast.show({
        kind: 'error',
        title: "Couldn't send application",
        message: 'Check your connection and try again.',
        action: { label: 'Retry', onPress: () => mutation.mutate(input) },
      });
    },
  });

  return mutation;
}
