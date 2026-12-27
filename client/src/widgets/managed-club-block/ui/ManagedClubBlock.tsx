import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatClubDate, useClub } from '@/entities/club';
import { useJoinRequests } from '@/entities/join-request';
import { ListRow, SectionHeader, Skeleton } from '@/shared/ui';

export function ManagedClubBlock({ clubId }: { clubId: string }) {
  const router = useRouter();
  const club = useClub(clubId);
  const requests = useJoinRequests(clubId);
  const newCount = requests.data?.total ?? 0;

  return (
    <View className="gap-2.5">
      <SectionHeader title="Club I manage" sub />
      {club.isPending ? <Skeleton className="h-18 w-full rounded-card" /> : null}
      {club.isLoadingError ? <Text className="px-1 text-small text-muted">Couldn't load your club.</Text> : null}
      {club.data ? (
        <ListRow
          title={club.data.title}
          subtitle={`${formatClubDate(club.data.startsAt)} · ${club.data.seatsTaken} of ${club.data.seatsTotal} seats`}
          trailing={
            newCount > 0 ? (
              <View className="h-7 justify-center rounded-pill bg-coral-tint px-2.5">
                <Text className="text-caption font-bold text-error-text">{newCount} new</Text>
              </View>
            ) : undefined
          }
          onPress={() => router.push({ pathname: '/club/[id]', params: { id: clubId } })}
        />
      ) : null}
    </View>
  );
}
