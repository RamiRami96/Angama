import { Alert } from 'react-native';
import { Button } from '@/shared/ui';
import { useLeaveClub } from '../model/useLeaveClub';

export function LeaveClubButton({ clubId, className }: { clubId: string; className?: string }) {
  const leave = useLeaveClub(clubId);
  const confirm = () =>
    Alert.alert('Leave this club?', 'Your seat will be given to someone else.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave club', style: 'destructive', onPress: () => leave.mutate() },
    ]);
  return <Button label="Leave club" variant="danger" className={className} loading={leave.isPending} onPress={confirm} />;
}
