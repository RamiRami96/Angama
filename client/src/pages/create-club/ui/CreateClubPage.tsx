import { useMe, type User } from '@/entities/user';
import { CreateClubForm, OrganizerNotice, useCreateClubForm } from '@/features/create-club';
import { useRefetchOnFocus } from '@/shared/lib';
import { Button, ErrorState, FloatingBar, Screen, ScreenHeader, Skeleton, SkeletonGroup } from '@/shared/ui';
import { HostedClub } from './HostedClub';

function CreateClubScreen({ user }: { user: User }) {
  const form = useCreateClubForm();
  return (
    <Screen
      header={<ScreenHeader title="Create a speaking club" />}
      bottomBar={
        <FloatingBar aboveTabBar>
          <Button label="Create club" className="flex-1" onPress={form.submit} loading={form.isPending} />
        </FloatingBar>
      }
      padBottom={false}
      contentClassName="gap-3 pb-52"
    >
      {user.role === 'user' ? <OrganizerNotice /> : null}
      <CreateClubForm control={form.control} errors={form.errors} />
    </Screen>
  );
}

export function CreateClubPage() {
  const me = useMe();
  useRefetchOnFocus();
  const header = <ScreenHeader title="Create a speaking club" />;

  if (me.isPending) {
    return (
      <Screen header={header}>
        <SkeletonGroup label="Loading">
          <Skeleton className="h-16 w-full rounded-input" />
          <Skeleton className="h-52 w-full rounded-input" />
        </SkeletonGroup>
      </Screen>
    );
  }
  if (me.isLoadingError) {
    return (
      <Screen header={header}>
        <ErrorState title="Couldn't load your profile" onRetry={me.refetch} />
      </Screen>
    );
  }
  if (me.data.hostedClubId) return <HostedClub clubId={me.data.hostedClubId} />;
  return <CreateClubScreen user={me.data} />;
}
