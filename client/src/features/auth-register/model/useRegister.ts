import { useMutation, useQueryClient } from '@tanstack/react-query';
import { register, saveToken } from '@/shared/api';
import { userKeys } from '@/entities/user';

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: register,
    onSuccess: async ({ token, user }) => {
      queryClient.setQueryData(userKeys.me(), user);
      await saveToken(token);
    },
  });
}
