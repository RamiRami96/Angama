import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const PRESSED_SCALE = 0.97;
const PRESS_MS = 100;

export function usePressScale() {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const to = (value: number) => {
    scale.value = reduceMotion ? 1 : withTiming(value, { duration: PRESS_MS });
  };

  return { style, onPressIn: () => to(PRESSED_SCALE), onPressOut: () => to(1) };
}
