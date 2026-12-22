import { useMutation } from '@tanstack/react-query';
import { clearToken, deleteAccount } from '@/shared/api';

export function useDeleteAccount() {
  return useMutation({
    mutationFn: async (password: string) => {
      await deleteAccount(password);
      await clearToken();
    },
  });
}
