import { Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useNotifications } from '@/entities/notification';
import { useMe } from '@/entities/user';
import { useRefetchOnFocus } from '@/shared/lib';
import { ErrorState, ListRow, Screen, SectionHeader } from '@/shared/ui';
import { ApplicationsBlock } from '@/widgets/applications-block';
import { GoingBlock } from '@/widgets/going-block';
import { ManagedClubBlock } from '@/widgets/managed-club-block';
import { ProfileCard, ProfileSkeleton } from '@/widgets/profile-card';
import { RequestsCarousel } from '@/widgets/requests-carousel';

export function ProfilePage() {
  const me = useMe();
  const router = useRouter();
  useRefetchOnFocus();
  const unread = useNotifications().data?.unread ?? 0;
  const title = <Text accessibilityRole="header" className="px-1 text-title text-ink">Profile</Text>;

  if (me.isPending) {
    return (
      <Screen>
        {title}
        <ProfileSkeleton />
      </Screen>
    );
  }
  if (me.isLoadingError) {
    return (
      <Screen>
        {title}
        <ErrorState title="Couldn't load your profile" onRetry={me.refetch} />
      </Screen>
    );
  }

  const { role, hostedClubId } = me.data;
  return (
    <Screen contentClassName="gap-4">
      {title}
      <ProfileCard user={me.data} />
      <ListRow title="Notifications" subtitle={unread > 0 ? `${unread} new` : 'Nothing new'} onPress={() => router.push('/notifications')} />
      {role === 'organizer' && hostedClubId ? (
        <>
          <RequestsCarousel clubId={hostedClubId} />
          <ManagedClubBlock clubId={hostedClubId} />
        </>
      ) : null}
      <SectionHeader title="My clubs" />
      <GoingBlock />
      {role === 'user' ? <ApplicationsBlock /> : null}
    </Screen>
  );
}
