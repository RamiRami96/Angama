import { View } from 'react-native';
import { Screen, ScreenHeader, Skeleton, SkeletonGroup } from '@/shared/ui';

export function ClubDetailsSkeleton() {
  return (
    <Screen header={<ScreenHeader />}>
      <SkeletonGroup label="Loading club">
        <Skeleton className="h-52 w-full rounded-card-lg" />
        <View className="flex-row gap-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 flex-1 rounded-card" />
          ))}
        </View>
        <Skeleton className="h-5 w-1/3 rounded-chip" />
        <Skeleton className="h-20 w-full rounded-card" />
      </SkeletonGroup>
    </Screen>
  );
}
