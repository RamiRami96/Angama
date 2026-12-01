import { useEffect } from 'react';
import {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '@/shared/theme';

const CHIP_MS = 150;

export function useSelectedProgress(selected: boolean) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(selected ? 1 : 0, { duration: reduceMotion ? 0 : CHIP_MS });
  }, [selected, reduceMotion, progress]);

  const fillStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(progress.value, [0, 1], [colors.ink.DEFAULT, colors.white]),
  }));
  const borderStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(progress.value, [0, 1], [colors.line.chip, colors.primary.end]),
  }));

  return { fillStyle, textStyle, borderStyle };
}
