import { Alert } from 'react-native';
import { Button } from '@/shared/ui';
import { useCancelClub } from '../model/useCancelClub';

export function CancelClubButton({ clubId, className }: { clubId: string; className?: string }) {
  const cancel = useCancelClub(clubId);
  const confirm = () =>
    Alert.alert('Cancel this club?', 'This cannot be undone. Members and requests will be removed.', [
      { text: 'Keep club', style: 'cancel' },
      { text: 'Cancel club', style: 'destructive', onPress: () => cancel.mutate() },
    ]);
  return <Button label="Cancel club" variant="danger" className={className} loading={cancel.isPending} onPress={confirm} />;
}
