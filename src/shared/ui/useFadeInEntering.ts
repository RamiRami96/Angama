import { useState } from 'react';
import { FadeInDown, useReducedMotion } from 'react-native-reanimated';

const STAGGER_MS = 60;
const MAX_STAGGERED = 6;

export function useFadeInEntering(index: number, enabled: boolean) {
  const reduceMotion = useReducedMotion();
  const [entering] = useState(() =>
    enabled && !reduceMotion ? FadeInDown.delay(Math.min(index, MAX_STAGGERED) * STAGGER_MS).duration(300) : undefined,
  );
  return entering;
}
