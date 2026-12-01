import { View } from 'react-native';
import { GlassCard, Skeleton, SkeletonGroup } from '@/shared/ui';

function CardSkeleton() {
  return (
    <GlassCard contentClassName="gap-3 p-4">
      <View className="flex-row justify-between">
        <Skeleton className="h-7 w-28 rounded-pill" />
        <Skeleton className="h-5 w-20 rounded-chip" />
      </View>
      <Skeleton className="h-6 w-4/5 rounded-chip" />
      <Skeleton className="h-4 w-3/5 rounded-chip" />
      <View className="flex-row items-center gap-2">
        <Skeleton className="h-7 w-7 rounded-pill" />
        <Skeleton className="h-4 w-32 rounded-chip" />
      </View>
    </GlassCard>
  );
}

export function ClubsSkeleton() {
  return (
    <SkeletonGroup label="Loading clubs" className="gap-3 pt-2">
      <View className="flex-row items-center justify-between">
        <Skeleton className="h-9 w-40 rounded-input" />
        <Skeleton className="h-11 w-11 rounded-pill" />
      </View>
      <Skeleton className="h-13 w-full rounded-pill" />
      <Skeleton className="h-13 w-full rounded-group" />
      <View className="flex-row gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-9 w-20 rounded-chip" />
        ))}
      </View>
      {[0, 1, 2].map((i) => (
        <CardSkeleton key={i} />
      ))}
    </SkeletonGroup>
  );
}
