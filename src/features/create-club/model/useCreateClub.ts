import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, createClub } from '@/shared/api';
import { clubKeys } from '@/entities/club';
import { userKeys } from '@/entities/user';
import { useToast } from '@/shared/ui';

export function useCreateClub() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: createClub,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.me() });
      queryClient.invalidateQueries({ queryKey: clubKeys.all() });
      toast.show({ kind: 'success', title: 'Club created', message: 'You are now an organizer.' });
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.status === 409) {
        toast.show({ kind: 'error', title: 'You already host a club', message: 'A person can host only one club.' });
        return;
      }
      toast.show({
        kind: 'error',
        title: "Couldn't create the club",
        message: 'Check your connection and try again.',
        action: { label: 'Retry', onPress: () => mutation.mutate(input) },
      });
    },
  });

  return mutation;
}
