import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { CirclePlus, LayoutGrid, User, type LucideIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, glassShadow, layout } from '@/shared/theme';
import { GlassBackground } from '@/shared/ui';
import { useTabPill } from '../model/useTabPill';

type Props = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
};

const items: Record<string, { label: string; icon: LucideIcon }> = {
  clubs: { label: 'Clubs', icon: LayoutGrid },
  host: { label: 'Host', icon: CirclePlus },
  profile: { label: 'Profile', icon: User },
};

export function TabBar({ state, navigateToTab }: Props) {
  const { bottom } = useSafeAreaInsets();
  const pill = useTabPill(state.index, state.routes.length);
  return (
    <View
      className="absolute rounded-pill"
      style={[glassShadow, { left: layout.barInset, right: layout.barInset, bottom: bottom + layout.barBottom, height: layout.tabBarHeight }]}
    >
      <View
        accessibilityRole="tablist"
        className="flex-1 flex-row overflow-hidden rounded-pill border border-glass-border p-1.5"
      >
        <GlassBackground />
        <View className="flex-1 flex-row" onLayout={(e) => pill.onLayout(e.nativeEvent.layout.width)}>
          <Animated.View
            pointerEvents="none"
            className="absolute inset-y-0 rounded-pill bg-primary-tint"
            style={[{ width: pill.itemWidth }, pill.pillStyle]}
          />
          {state.routes.map((route, index) => {
            const item = items[route.name];
            const active = state.index === index;
            const color = active ? colors.primary.dark : colors.muted;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                onPress={() => navigateToTab(route.key)}
                className="flex-1 items-center justify-center gap-0.5"
              >
                <item.icon size={24} color={color} />
                <Text className={`text-caption ${active ? 'font-bold text-primary-dark' : 'font-semibold text-muted'}`}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
