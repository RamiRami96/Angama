import { View } from 'react-native';
import { Inbox } from 'lucide-react-native';
import { useMe } from '@/entities/user';
import { useJoinRequests } from '@/entities/join-request';
import { ReviewRequestCard } from '@/features/review-request';
import { EmptyState, ErrorState, PagedList, Screen, ScreenHeader, Skeleton, SkeletonGroup } from '@/shared/ui';

export function RequestsListPage() {
  const me = useMe();
  const requests = useJoinRequests(me.data?.hostedClubId ?? null);
  const header = <ScreenHeader title={`Requests to review${requests.data ? ` (${requests.data.total})` : ''}`} />;

  if (me.isLoadingError || requests.isLoadingError) {
    return (
      <Screen scroll={false} header={header}>
        <ErrorState title="Couldn't load requests" onRetry={() => { me.refetch(); requests.refetch(); }} />
      </Screen>
    );
  }
  const hostsNoClub = me.data?.hostedClubId === null; // the requests query is off then, so it stays pending
  if (!hostsNoClub && (me.isPending || requests.isPending)) {
    return (
      <Screen scroll={false} header={header}>
        <SkeletonGroup label="Loading requests">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36 w-full rounded-card" />
          ))}
        </SkeletonGroup>
      </Screen>
    );
  }
  if (!requests.data?.items.length) {
    return (
      <Screen scroll={false} header={header}>
        <EmptyState icon={Inbox} title="No requests right now" message="New requests will show up here." />
      </Screen>
    );
  }
  return (
    <Screen scroll={false} padBottom={false} header={header}>
      <View className="-mx-5 flex-1">
        <PagedList
          data={requests.data.items}
          keyExtractor={(request) => request.id}
          renderItem={(request) => <ReviewRequestCard request={request} />}
          onEndReached={() => requests.hasNextPage && !requests.isFetchingNextPage && requests.fetchNextPage()}
          isFetchingNext={requests.isFetchingNextPage}
        />
      </View>
    </Screen>
  );
}
