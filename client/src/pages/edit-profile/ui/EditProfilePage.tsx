import { useRouter } from 'expo-router';
import { useMe } from '@/entities/user';
import { EditProfileForm, useEditProfileForm } from '@/features/edit-profile';
import { LogOutButton } from '@/features/log-out';
import { UploadAvatar } from '@/features/upload-avatar';
import { Button, ErrorState, FloatingBar, Screen, ScreenHeader, Skeleton, SkeletonGroup } from '@/shared/ui';
import type { User } from '@/entities/user';

function EditProfileScreen({ user }: { user: User }) {
  const form = useEditProfileForm(user);
  const router = useRouter();
  return (
    <Screen
      contentClassName="gap-5"
      header={<ScreenHeader title="Edit profile" />}
      bottomBar={
        <FloatingBar>
          <Button label="Save changes" className="flex-1" onPress={form.submit} loading={form.isPending} />
        </FloatingBar>
      }
    >
      <UploadAvatar user={user} />
      <EditProfileForm control={form.control} errors={form.errors} />
      <LogOutButton />
      <Button label="Delete account" variant="glass" onPress={() => router.push('/delete-account')} />
    </Screen>
  );
}

export function EditProfilePage() {
  const me = useMe();
  const header = <ScreenHeader title="Edit profile" />;

  if (me.isPending) {
    return (
      <Screen header={header}>
        <SkeletonGroup label="Loading profile">
          <Skeleton className="h-24 w-24 self-center rounded-pill" />
          <Skeleton className="h-40 w-full rounded-group" />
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
  return <EditProfileScreen user={me.data} />;
}
