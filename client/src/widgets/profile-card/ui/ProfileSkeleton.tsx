import { View } from 'react-native';
import { GlassCard, Skeleton, SkeletonGroup } from '@/shared/ui';

export function ProfileSkeleton() {
  return (
    <SkeletonGroup label="Loading profile">
      <GlassCard contentClassName="gap-3 p-4">
        <View className="flex-row items-center gap-3">
          <Skeleton className="h-15 w-15 rounded-pill" />
          <View className="flex-1 gap-2">
            <Skeleton className="h-5 w-40 rounded-chip" />
            <Skeleton className="h-4 w-48 rounded-chip" />
          </View>
        </View>
        <View className="flex-row gap-2">
          <Skeleton className="h-8 w-20 rounded-chip" />
          <Skeleton className="h-8 w-20 rounded-chip" />
        </View>
      </GlassCard>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-18 w-full rounded-card" />
      ))}
    </SkeletonGroup>
  );
}
