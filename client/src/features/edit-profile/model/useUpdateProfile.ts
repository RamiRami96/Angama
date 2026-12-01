import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, updateProfile } from '@/shared/api';
import { userKeys } from '@/entities/user';
import { useToast } from '@/shared/ui';

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: (user) => {
      queryClient.setQueryData(userKeys.me(), user);
      toast.show({ kind: 'success', title: 'Changes saved', message: 'Your profile is up to date.' });
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.status === 409) return;
      toast.show({
        kind: 'error',
        title: "Couldn't save changes",
        message: 'Check your connection and try again.',
        action: { label: 'Retry', onPress: () => mutation.mutate(input) },
      });
    },
  });

  return mutation;
}
