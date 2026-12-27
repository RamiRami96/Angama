import { useLocalSearchParams } from 'expo-router';
import { ClubSummaryCard, useClub } from '@/entities/club';
import {
  ApplyForm,
  NextStepsCard,
  ProfileSharedCard,
  useApplyForm,
  useLastSeatWarning,
} from '@/features/apply-to-club';
import { Button, ErrorState, FloatingBar, Screen, ScreenHeader, Skeleton, SkeletonGroup } from '@/shared/ui';

export function ApplyPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const club = useClub(id);
  const form = useApplyForm(id);
  useLastSeatWarning(club.data);

  const header = <ScreenHeader title="Apply to join" />;

  if (club.isPending) {
    return (
      <Screen header={header}>
        <SkeletonGroup label="Loading club">
          <Skeleton className="h-28 w-full rounded-card" />
          <Skeleton className="h-28 w-full rounded-input" />
        </SkeletonGroup>
      </Screen>
    );
  }
  if (club.isLoadingError) {
    return (
      <Screen header={header}>
        <ErrorState title="Couldn't load this club" onRetry={club.refetch} />
      </Screen>
    );
  }

  const organizerName = club.data.organizer.name;
  return (
    <Screen
      header={header}
      bottomBar={
        <FloatingBar>
          <Button label="Send application" className="flex-1" onPress={form.submit} loading={form.isPending} />
        </FloatingBar>
      }
    >
      <ClubSummaryCard club={club.data} />
      <ApplyForm
        control={form.control}
        organizerName={organizerName}
        length={form.length}
        error={form.errors.message?.message}
      />
      <ProfileSharedCard />
      <NextStepsCard organizerName={organizerName} />
    </Screen>
  );
}
