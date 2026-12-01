import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glassShadow, layout } from '@/shared/theme';
import { GlassBackground } from './GlassBackground';

export function FloatingBar({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View
      className="absolute rounded-pill"
      style={[glassShadow, { left: layout.barInset, right: layout.barInset, bottom: bottom + layout.barBottom }]}
    >
      <View className="flex-row items-center gap-3 overflow-hidden rounded-pill border border-glass-border p-2">
        <GlassBackground />
        {children}
      </View>
    </View>
  );
}
