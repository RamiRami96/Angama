import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { colors, glassShadow } from '@/shared/theme';
import { AnimatedPressable } from './AnimatedPressable';
import { GlassBackground } from './GlassBackground';

type Props = {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
};

export function ListRow({ title, subtitle, leading, trailing, onPress }: Props) {
  const content = (
    <View className="min-h-18 flex-row items-center gap-3.5 overflow-hidden rounded-card border border-glass-border px-3.5 py-3">
      <GlassBackground />
      {leading}
      <View className="flex-1 gap-0.5">
        <Text className="text-body font-bold text-ink" numberOfLines={2}>{title}</Text>
        {subtitle ? <Text className="text-small text-muted" numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {trailing ? <View className="self-center">{trailing}</View> : null}
      {onPress && !trailing ? <ChevronRight size={20} color={colors.muted} /> : null}
    </View>
  );

  if (!onPress) return <View className="rounded-card" style={glassShadow}>{content}</View>;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      className="rounded-card"
      style={glassShadow}
    >
      {content}
    </AnimatedPressable>
  );
}
