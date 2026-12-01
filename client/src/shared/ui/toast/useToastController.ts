import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveToast, ToastInput } from './types';

const AUTO_HIDE_MS = 4000;

export function useToastController() {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const nextId = useRef(1);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback((input: ToastInput) => {
    clearTimeout(timer.current);
    setToast({ ...input, id: nextId.current++ });
    if (input.kind !== 'error') timer.current = setTimeout(() => setToast(null), AUTO_HIDE_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { toast, show, hide };
}
