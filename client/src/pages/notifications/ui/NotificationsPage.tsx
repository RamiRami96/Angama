import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useNotifications, useReadNotifications } from '@/entities/notification';
import { Button, EmptyState, ErrorState, ListRow, Screen, ScreenHeader, Skeleton, SkeletonGroup } from '@/shared/ui';

const TITLES = { request_received: 'New request', request_approved: 'You are in', request_declined: 'Request declined' };

export function NotificationsPage() {
  const router = useRouter();
  const notifications = useNotifications();
  const readAll = useReadNotifications();
  const header = <ScreenHeader title="Notifications" />;

  if (notifications.isPending) {
    return (
      <Screen scroll={false} header={header}>
        <SkeletonGroup label="Loading notifications">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-18 w-full rounded-card" />
          ))}
        </SkeletonGroup>
      </Screen>
    );
  }
  if (notifications.isLoadingError) {
    return (
      <Screen scroll={false} header={header}>
        <ErrorState title="Couldn't load notifications" onRetry={notifications.refetch} />
      </Screen>
    );
  }

  const { items, unread } = notifications.data;
  if (items.length === 0) {
    return (
      <Screen scroll={false} header={header}>
        <EmptyState icon={Bell} title="Nothing yet" message="New requests and answers to your requests show up here." />
      </Screen>
    );
  }
  return (
    <Screen header={header} contentClassName="gap-2.5">
      {unread > 0 ? (
        <Button label={`Mark ${unread} as read`} variant="glass" onPress={() => readAll.mutate()} />
      ) : null}
      {items.map((item) => (
        <ListRow
          key={item.id}
          title={`${item.read ? '' : '• '}${TITLES[item.type]}`}
          subtitle={item.data.clubTitle}
          onPress={() => router.push({ pathname: '/club/[id]', params: { id: item.data.clubId } })}
        />
      ))}
    </Screen>
  );
}
