import { useMutation } from '@tanstack/react-query';
import { clearToken, deleteAccount } from '@/shared/api';
import { useToast } from '@/shared/ui';

export function useDeleteAccount() {
  const toast = useToast();

  return useMutation({
    mutationFn: async (password: string) => {
      await deleteAccount(password);
      toast.hide(); // its Retry would run for the next person who logs in
      await clearToken();
    },
  });
}
