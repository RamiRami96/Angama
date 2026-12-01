import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { getSeatsLeft, getSeatsText, type Club } from '@/entities/club';
import { useMyApplicationFor } from '@/entities/application';
import { WithdrawButton } from '@/features/withdraw-application';
import { Button, FloatingBar, StatusChip } from '@/shared/ui';

function Left({ title, note }: { title?: string; note: string }) {
  return (
    <View className="flex-1 gap-0.5 pl-3">
      {title ? <Text className="text-body font-bold text-ink">{title}</Text> : null}
      <Text className="text-caption text-muted">{note}</Text>
    </View>
  );
}

export function GuestBar({ club }: { club: Club }) {
  const router = useRouter();
  const application = useMyApplicationFor(club.id);
  const isFull = getSeatsLeft(club) === 0;

  if (club.myStatus === 'pending') {
    return (
      <FloatingBar>
        <View className="flex-1 gap-1 pl-3">
          <StatusChip kind="pending" />
          <Text className="text-caption text-muted">Waiting for the organizer</Text>
        </View>
        {application ? <WithdrawButton applicationId={application.id} clubId={club.id} message={application.message} /> : null}
      </FloatingBar>
    );
  }
  if (club.myStatus === 'declined') {
    return (
      <FloatingBar>
        <View className="flex-1 gap-1 pl-3">
          <StatusChip kind="declined" />
          <Text className="text-caption text-muted">The organizer declined your request</Text>
        </View>
      </FloatingBar>
    );
  }
  return (
    <FloatingBar>
      <Left
        title={getSeatsText(club)}
        note={isFull ? 'Check back for new seats' : 'The organizer approves each request'}
      />
      <Button
        label={isFull ? 'Full' : 'Apply to join'}
        disabled={isFull}
        onPress={() => router.push({ pathname: '/club/[id]/apply', params: { id: club.id } })}
      />
    </FloatingBar>
  );
}
