import { useEffect } from 'react';
import { useRootNavigationState, useRouter, useSegments } from 'expo-router';
import { useSession } from '@/shared/api';

export function useRouteGuard() {
  const { isReady, isLoggedIn } = useSession();
  const router = useRouter();
  const inAuth = useSegments()[0] === '(auth)';
  const navigationReady = !!useRootNavigationState()?.key;

  useEffect(() => {
    if (!isReady || !navigationReady) return;
    if (!isLoggedIn && !inAuth) router.replace('/log-in');
    if (isLoggedIn && inAuth) router.replace('/clubs');
  }, [isReady, navigationReady, isLoggedIn, inAuth, router]);
}
