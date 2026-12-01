import { useEffect } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

const SHIMMER_MS = 1400;

export function useSkeletonShimmer() {
  const reduceMotion = useReducedMotion();
  const width = useSharedValue(0);
  const progress = useSharedValue(-1);

  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withRepeat(withTiming(1, { duration: SHIMMER_MS }), -1, false);
  }, [reduceMotion, progress]);

  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: progress.value * width.value }] }));
  const onLayout = (e: LayoutChangeEvent) => {
    width.value = e.nativeEvent.layout.width;
  };

  return { reduceMotion, sweep, onLayout };
}
