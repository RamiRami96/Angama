import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { User } from 'lucide-react-native';
import { useClubs } from '@/entities/club';
import { ClubFilterBar, useClubFilters } from '@/features/filter-clubs';
import { useRefetchOnFocus } from '@/shared/lib';
import { IconButton, Screen, Wordmark } from '@/shared/ui';
import { ClubCardList, ClubsSkeleton } from '@/widgets/club-card-list';

export function ClubsPage() {
  const router = useRouter();
  const controls = useClubFilters();
  const clubs = useClubs(controls.filters);
  useRefetchOnFocus();

  if (clubs.isPending) {
    return (
      <Screen scroll={false} contentClassName="px-0">
        <ClubsSkeleton />
      </Screen>
    );
  }

  const header = (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <Wordmark />
        <IconButton icon={User} label="Open my profile" onPress={() => router.navigate('/profile')} />
      </View>
      <ClubFilterBar controls={controls} />
    </View>
  );

  return (
    <Screen scroll={false} padBottom={false} header={header}>
      <ClubCardList
        clubs={clubs.data}
        isError={clubs.isError && !clubs.data}
        onRetry={clubs.refetch}
        onOpen={(club) => router.push({ pathname: '/club/[id]', params: { id: club.id } })}
        onEndReached={() => clubs.hasNextPage && !clubs.isFetchingNextPage && !clubs.isPlaceholderData && clubs.fetchNextPage()}
        isFetchingNext={clubs.isFetchingNextPage}
      />
    </Screen>
  );
}
