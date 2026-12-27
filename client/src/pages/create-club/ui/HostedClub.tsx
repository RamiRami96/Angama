import { Share } from 'lucide-react-native';
import { ClubAbout, ClubFacts, ParticipantsCard, useClub, useShareClub } from '@/entities/club';
import { ErrorState, IconButton, Screen, ScreenHeader, Skeleton, SkeletonGroup } from '@/shared/ui';
import { ClubBottomBar } from '@/widgets/club-bottom-bar';
import { ClubHero } from '@/widgets/club-hero';

export function HostedClub({ clubId }: { clubId: string }) {
  const club = useClub(clubId);
  const share = useShareClub(club.data);

  if (club.isPending) {
    return (
      <Screen header={<ScreenHeader />}>
        <SkeletonGroup label="Loading your club">
          <Skeleton className="h-52 w-full rounded-card-lg" />
          <Skeleton className="h-16 w-full rounded-card" />
        </SkeletonGroup>
      </Screen>
    );
  }
  if (club.isLoadingError) {
    return (
      <Screen header={<ScreenHeader />}>
        <ErrorState title="Couldn't load your club" onRetry={club.refetch} />
      </Screen>
    );
  }
  return (
    <Screen
      header={<ScreenHeader right={<IconButton icon={Share} label="Share this club" onPress={share} />} />}
      bottomBar={<ClubBottomBar club={club.data} mode="host" aboveTabBar />}
      padBottom={false}
      contentClassName="gap-3 pb-52"
    >
      <ClubHero club={club.data} mode="host" />
      <ClubFacts club={club.data} />
      <ClubAbout club={club.data} />
      <ParticipantsCard club={club.data} />
    </Screen>
  );
}
