import { useSyncExternalStore } from 'react';
import { getToken, isTokenReady, subscribeToken } from './token';

export function useSession() {
  const token = useSyncExternalStore(subscribeToken, getToken);
  const isReady = useSyncExternalStore(subscribeToken, isTokenReady);
  return { token, isReady, isLoggedIn: token !== null };
}
