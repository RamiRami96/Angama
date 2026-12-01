import { useEffect, useRef } from 'react';

export function useFirstLoadAnimation(hasItems: boolean): boolean {
  const shown = useRef(false);

  useEffect(() => {
    if (hasItems) shown.current = true;
  }, [hasItems]);

  return !shown.current;
}
