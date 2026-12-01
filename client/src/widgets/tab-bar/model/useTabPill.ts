import { useEffect, useState } from 'react';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

export function useTabPill(activeIndex: number, count: number) {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const itemWidth = width / count;
  const x = useSharedValue(0);

  useEffect(() => {
    const target = activeIndex * itemWidth;
    x.value = reduceMotion ? target : withSpring(target, { damping: 18, stiffness: 180 });
  }, [activeIndex, itemWidth, reduceMotion, x]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return { itemWidth, pillStyle, onLayout: (w: number) => setWidth(w) };
}
