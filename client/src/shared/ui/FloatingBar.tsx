import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glassShadow, layout } from '@/shared/theme';
import { GlassBackground } from './GlassBackground';

type Props = { children: ReactNode; aboveTabBar?: boolean };

export function FloatingBar({ children, aboveTabBar }: Props) {
  const { bottom } = useSafeAreaInsets();
  const offset = aboveTabBar ? layout.tabBarHeight + layout.barBottom : 0;
  return (
    <View
      className="absolute rounded-pill"
      style={[glassShadow, { left: layout.barInset, right: layout.barInset, bottom: bottom + layout.barBottom + offset }]}
    >
      <View className="flex-row items-center gap-3 overflow-hidden rounded-pill border border-glass-border p-2">
        <GlassBackground />
        {children}
      </View>
    </View>
  );
}
