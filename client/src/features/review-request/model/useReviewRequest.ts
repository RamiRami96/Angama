import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, reviewRequest, type ReviewStatus } from '@/shared/api';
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

  const refresh = (clubId: string) => {
    queryClient.invalidateQueries({ queryKey: requestKeys.list(clubId) });
    queryClient.invalidateQueries({ queryKey: clubKeys.detail(clubId) });
  };

  const mutation = useMutation({
    mutationFn: ({ requestId, status }: Input) => reviewRequest(requestId, status),
    onSuccess: (_data, input) => {
      refresh(input.clubId);
      if (input.status === 'approved') {
        toast.show({ kind: 'success', title: 'Request approved', message: `${input.userName} can now join ${input.clubTitle}.` });
      } else {
        toast.show({ kind: 'info', title: 'Request declined', message: `${input.userName} will see the answer.` });
      }
    },
    onError: (error, input) => {
      // The club is full, or the request was answered or withdrawn: trying again cannot help.
      if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
        refresh(input.clubId);
        toast.show({ kind: 'error', title: "Couldn't update the request", message: error.message });
        return;
      }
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
