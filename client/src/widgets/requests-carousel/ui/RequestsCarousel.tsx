import { FlatList, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useJoinRequests } from '@/entities/join-request';
import { ReviewRequestCard } from '@/features/review-request';
import { layout } from '@/shared/theme';
import { Button, SectionHeader, Skeleton, SkeletonGroup } from '@/shared/ui';

const SNAP = layout.requestCardWidth + layout.requestGap;

export function RequestsCarousel({ clubId }: { clubId: string }) {
  const router = useRouter();
  const requests = useJoinRequests(clubId);

  if (requests.isPending) {
    return (
      <SkeletonGroup label="Loading requests">
        <Skeleton className="h-40 w-full rounded-card" />
      </SkeletonGroup>
    );
  }
  if (requests.isLoadingError) {
    return (
      <View className="items-start gap-2">
        <Text className="px-1 text-small text-muted">Couldn't load requests.</Text>
        <Button label="Try again" variant="glass" onPress={() => requests.refetch()} />
      </View>
    );
  }

  const { items, total } = requests.data;
  return (
    <View className="gap-2">
      <SectionHeader
        sub
        title={`Requests to review (${total})`}
        action={total > 0 ? { label: 'Show all', onPress: () => router.push('/requests') } : undefined}
      />
      {total === 0 ? <Text className="px-1 text-small text-muted">No requests right now.</Text> : null}
      <FlatList
        horizontal
        data={items}
        keyExtractor={(request) => request.id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={SNAP}
        snapToAlignment="start"
        decelerationRate="fast"
        className="-mx-5 -my-4"
        contentContainerClassName="px-5 py-4"
        ItemSeparatorComponent={() => <View style={{ width: layout.requestGap }} />}
        renderItem={({ item }) => (
          <View style={{ width: layout.requestCardWidth }}>
            <ReviewRequestCard request={item} />
          </View>
        )}
        accessibilityLabel="Requests to review, scroll sideways"
      />
    </View>
  );
}
