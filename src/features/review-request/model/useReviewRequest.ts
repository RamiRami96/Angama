import { useMutation, useQueryClient } from '@tanstack/react-query';
import { reviewRequest, type ReviewStatus } from '@/shared/api';
import { clubKeys } from '@/entities/club';
import { requestKeys } from '@/entities/join-request';
import { useToast } from '@/shared/ui';

type Input = {
  requestId: string;
  clubId: string;
  status: ReviewStatus;
  userName: string;
  clubTitle: string;
};

export function useReviewRequest() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: ({ requestId, status }: Input) => reviewRequest(requestId, status),
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: requestKeys.list(input.clubId) });
      queryClient.invalidateQueries({ queryKey: clubKeys.detail(input.clubId) });
      if (input.status === 'approved') {
        toast.show({ kind: 'success', title: 'Request approved', message: `${input.userName} can now join ${input.clubTitle}.` });
      } else {
        toast.show({ kind: 'info', title: 'Request declined', message: `${input.userName} will see the answer.` });
      }
    },
    onError: (_error, input) => {
      toast.show({
        kind: 'error',
        title: "Couldn't update the request",
        message: 'Check your connection and try again.',
        action: { label: 'Retry', onPress: () => mutation.mutate(input) },
      });
    },
  });

  return mutation;
}
