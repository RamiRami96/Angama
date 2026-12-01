import { View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { colors, glassShadow } from '@/shared/theme';
import { AnimatedPressable } from './AnimatedPressable';
import { GlassBackground } from './GlassBackground';

type Props = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
};

export function IconButton({ icon: Icon, label, onPress }: Props) {
  return (
    <AnimatedPressable
      fill
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-11 w-11 rounded-pill"
      style={glassShadow}
    >
      <View className="flex-1 items-center justify-center overflow-hidden rounded-pill border border-glass-border">
        <GlassBackground />
        <Icon size={22} color={colors.primary.dark} />
      </View>
    </AnimatedPressable>
  );
}
