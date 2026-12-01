import { useEffect } from 'react';
import { loadToken, useSession } from '@/shared/api';
import { queryClient } from './queryClient';

export function useAuthBootstrap(): boolean {
  const { isReady, isLoggedIn } = useSession();

  useEffect(() => {
    loadToken();
  }, []);

  useEffect(() => {
    if (isReady && !isLoggedIn) queryClient.clear();
  }, [isReady, isLoggedIn]);

  return isReady;
}
