import type { ReactNode } from 'react';
import Animated from 'react-native-reanimated';
import { useFadeInEntering } from './useFadeInEntering';

type Props = { index: number; enabled: boolean; children: ReactNode };

export function FadeInItem({ index, enabled, children }: Props) {
  const entering = useFadeInEntering(index, enabled);
  return <Animated.View entering={entering}>{children}</Animated.View>;
}
