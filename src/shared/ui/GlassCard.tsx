import type { ReactNode } from 'react';
import { View } from 'react-native';
import { glassShadow } from '@/shared/theme';
import { GlassBackground } from './GlassBackground';

type Props = {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  large?: boolean;
};

export function GlassCard({ children, className = '', contentClassName = 'p-4', large }: Props) {
  const radius = large ? 'rounded-card-lg' : 'rounded-card';
  return (
    <View className={`${radius} ${className}`} style={glassShadow}>
      <View className={`${radius} overflow-hidden border border-glass-border`}>
        <GlassBackground />
        <View className={contentClassName}>{children}</View>
      </View>
    </View>
  );
}
