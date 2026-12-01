import type { ReactNode } from 'react';
import { useAuthBootstrap } from './useAuthBootstrap';

export function AuthProvider({ children }: { children: ReactNode }) {
  const isReady = useAuthBootstrap();

  return isReady ? <>{children}</> : null;
}
