import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { CalendarX } from 'lucide-react-native';
import { ClubRow, useGoingClubs } from '@/entities/club';
import { EmptyState, ErrorState, FadeInItem, PagedList, Screen, ScreenHeader, Skeleton, SkeletonGroup, StatusChip, useFirstLoadAnimation } from '@/shared/ui';

export function GoingListPage() {
  const router = useRouter();
  const going = useGoingClubs();
  const animate = useFirstLoadAnimation(!!going.data?.items.length);
  const header = <ScreenHeader title={`Going${going.data ? ` (${going.data.total})` : ''}`} />;

  if (going.isPending) {
    return (
      <Screen scroll={false} header={header}>
        <SkeletonGroup label="Loading your clubs">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-18 w-full rounded-card" />
          ))}
        </SkeletonGroup>
      </Screen>
    );
  }
  if (going.isLoadingError) {
    return (
      <Screen scroll={false} header={header}>
        <ErrorState title="Couldn't load your clubs" onRetry={going.refetch} />
      </Screen>
    );
  }
  if (going.data.items.length === 0) {
    return (
      <Screen scroll={false} header={header}>
        <EmptyState icon={CalendarX} title="No clubs yet" message="Clubs you join will show up here." />
      </Screen>
    );
  }
  return (
    <Screen scroll={false} padBottom={false} header={header}>
      <View className="-mx-5 flex-1">
        <PagedList
          data={going.data.items}
          keyExtractor={(club) => club.id}
          renderItem={(club, index) => (
            <FadeInItem index={index} enabled={animate}>
              <ClubRow
                club={club}
                trailing={<StatusChip kind="approved" />}
                onPress={() => router.push({ pathname: '/club/[id]', params: { id: club.id } })}
              />
            </FadeInItem>
          )}
          onEndReached={() => going.hasNextPage && !going.isFetchingNextPage && going.fetchNextPage()}
          isFetchingNext={going.isFetchingNextPage}
        />
      </View>
    </Screen>
  );
}
