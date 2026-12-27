import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { ClubRow, useGoingClubs } from '@/entities/club';
import { Button, ErrorState, SectionHeader, Skeleton, SkeletonGroup, StatusChip } from '@/shared/ui';

const PREVIEW_COUNT = 2;

export function GoingBlock() {
  const router = useRouter();
  const going = useGoingClubs();

  if (going.isPending) {
    return (
      <SkeletonGroup label="Loading your clubs">
        <Skeleton className="h-18 w-full rounded-card" />
        <Skeleton className="h-18 w-full rounded-card" />
      </SkeletonGroup>
    );
  }
  if (going.isLoadingError) return <ErrorState title="Couldn't load your clubs" onRetry={going.refetch} />;

  const { items, total } = going.data;
  return (
    <View className="gap-2.5">
      <SectionHeader title={`Going (${total})`} sub />
      {total === 0 ? <Text className="px-1 text-small text-muted">You have not joined any club yet.</Text> : null}
      {items.slice(0, PREVIEW_COUNT).map((club) => (
        <ClubRow
          key={club.id}
          club={club}
          trailing={<StatusChip kind="approved" />}
          onPress={() => router.push({ pathname: '/club/[id]', params: { id: club.id } })}
        />
      ))}
      {total > PREVIEW_COUNT ? (
        <Button label={`Show all ${total}`} variant="glass" icon={ChevronRight} onPress={() => router.push('/going')} />
      ) : null}
    </View>
  );
}
