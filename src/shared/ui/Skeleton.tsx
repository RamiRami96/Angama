import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { shimmer } from '@/shared/theme';
import { useSkeletonShimmer } from './useSkeletonShimmer';

export function Skeleton({ className = '' }: { className?: string }) {
  const { reduceMotion, sweep, onLayout } = useSkeletonShimmer();

  return (
    <View className={`overflow-hidden bg-ink-skeleton ${className}`} onLayout={onLayout}>
      {reduceMotion ? null : (
        <Animated.View className="absolute inset-0" style={sweep}>
          <LinearGradient colors={shimmer} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        </Animated.View>
      )}
    </View>
  );
}
