import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { usePressScale } from './usePressScale';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  className?: string;
  style?: StyleProp<ViewStyle>;
  fill?: boolean;
  children: ReactNode;
};

export function AnimatedPressable({ children, className, style, fill, onPressIn, onPressOut, ...rest }: Props) {
  const press = usePressScale();
  return (
    <Animated.View className={className} style={[style, press.style]}>
      <Pressable
        {...rest}
        className={fill ? 'flex-1' : undefined}
        onPressIn={(e) => {
          press.onPressIn();
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          press.onPressOut();
          onPressOut?.(e);
        }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
