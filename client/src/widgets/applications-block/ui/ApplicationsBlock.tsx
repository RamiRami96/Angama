import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ApplicationCard, useMyApplications } from '@/entities/application';
import { formatClubWhen } from '@/entities/club';
import { WithdrawButton } from '@/features/withdraw-application';
import { ErrorState, SectionHeader, Skeleton, SkeletonGroup } from '@/shared/ui';

export function ApplicationsBlock() {
  const router = useRouter();
  const applications = useMyApplications();

  if (applications.isPending) {
    return (
      <SkeletonGroup label="Loading applications">
        <Skeleton className="h-24 w-full rounded-card" />
      </SkeletonGroup>
    );
  }
  if (applications.isLoadingError) return <ErrorState title="Couldn't load applications" onRetry={applications.refetch} />;

  return (
    <View className="gap-2.5">
      <SectionHeader title="Applications" sub />
      {applications.data.length === 0 ? (
        <Text className="px-1 text-small text-muted">No applications yet. Find a club and apply.</Text>
      ) : null}
      {applications.data.map((application) => (
        <ApplicationCard
          key={application.id}
          application={application}
          when={`${formatClubWhen(application.club.startsAt)} · ${application.club.place}`}
          onPress={() => router.push({ pathname: '/club/[id]', params: { id: application.club.id } })}
          footer={
            application.status === 'pending' ? (
              <WithdrawButton
                applicationId={application.id}
                clubId={application.club.id}
                message={application.message}
                className="self-start"
              />
            ) : undefined
          }
        />
      ))}
    </View>
  );
}
