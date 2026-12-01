import Animated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { colors, gradientPoints, gradients } from '@/shared/theme';
import { AnimatedPressable } from './AnimatedPressable';
import { GlassBackground } from './GlassBackground';
import { useSelectedProgress } from './useSelectedProgress';

type Props = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: LucideIcon;
};

export function Chip({ label, selected = false, onPress, icon: Icon }: Props) {
  const anim = useSelectedProgress(selected);
  return (
    <AnimatedPressable
      fill
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={4}
      onPress={onPress}
      className="h-9 self-start"
    >
      <Animated.View className="h-9 flex-row items-center gap-1.5 overflow-hidden rounded-chip border px-4" style={anim.borderStyle}>
        <GlassBackground />
        <Animated.View pointerEvents="none" className="absolute inset-0" style={anim.fillStyle}>
          <LinearGradient colors={gradients.primary} {...gradientPoints} style={{ flex: 1 }} />
        </Animated.View>
        {Icon ? <Icon size={16} color={selected ? colors.white : colors.ink.DEFAULT} /> : null}
        <Animated.Text className="text-small font-semibold" style={anim.textStyle}>
          {label}
        </Animated.Text>
      </Animated.View>
    </AnimatedPressable>
  );
}
