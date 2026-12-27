import { useLocalSearchParams } from 'expo-router';
import { Share } from 'lucide-react-native';
import {
  ClubAbout,
  ClubFacts,
  OrganizerCard,
  ParticipantsCard,
  getClubViewMode,
  useClub,
  useShareClub,
} from '@/entities/club';
import { useMe } from '@/entities/user';
import { ErrorState, IconButton, Screen, ScreenHeader } from '@/shared/ui';
import { ClubBottomBar } from '@/widgets/club-bottom-bar';
import { ClubHero } from '@/widgets/club-hero';
import { ClubDetailsSkeleton } from './ClubDetailsSkeleton';

export function ClubDetailsPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const club = useClub(id);
  const me = useMe();
  const share = useShareClub(club.data);

  if (club.isPending) return <ClubDetailsSkeleton />;
  if (club.isLoadingError) {
    return (
      <Screen header={<ScreenHeader />}>
        <ErrorState title="Couldn't load this club" onRetry={club.refetch} />
      </Screen>
    );
  }

  const mode = getClubViewMode(club.data, me.data);
  return (
    <Screen
      header={<ScreenHeader right={<IconButton icon={Share} label="Share this club" onPress={share} />} />}
      bottomBar={<ClubBottomBar club={club.data} mode={mode} />}
    >
      <ClubHero club={club.data} mode={mode} />
      <ClubFacts club={club.data} />
      <ClubAbout club={club.data} />
      {mode === 'host' ? <ParticipantsCard club={club.data} /> : <OrganizerCard club={club.data} />}
    </Screen>
  );
}
