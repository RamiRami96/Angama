import { useMutation, useQueryClient } from '@tanstack/react-query';
import { login, saveToken } from '@/shared/api';
import { userKeys } from '@/entities/user';

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    onSuccess: async ({ token, user }) => {
      queryClient.setQueryData(userKeys.me(), user);
      await saveToken(token);
    },
  });
}
