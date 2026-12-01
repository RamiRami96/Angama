import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { cancelClub } from '@/shared/api';
import { clubKeys } from '@/entities/club';
import { requestKeys } from '@/entities/join-request';
import { userKeys } from '@/entities/user';
import { useToast } from '@/shared/ui';

export function useCancelClub(clubId: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: () => cancelClub(clubId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.me() });
      queryClient.invalidateQueries({ queryKey: clubKeys.all() });
      queryClient.invalidateQueries({ queryKey: requestKeys.all() });
      toast.show({ kind: 'success', title: 'Club cancelled', message: 'Members will see that it is gone.' });
      router.navigate('/profile');
    },
    onError: () => {
      toast.show({
        kind: 'error',
        title: "Couldn't cancel the club",
        message: 'Check your connection and try again.',
        action: { label: 'Retry', onPress: () => mutation.mutate() },
      });
    },
  });

  return mutation;
}
