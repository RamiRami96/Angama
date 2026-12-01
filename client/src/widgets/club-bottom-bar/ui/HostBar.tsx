import { useRouter } from 'expo-router';
import type { Club } from '@/entities/club';
import { CancelClubButton } from '@/features/cancel-club';
import { Button, FloatingBar } from '@/shared/ui';

export function HostBar({ club }: { club: Club }) {
  const router = useRouter();
  return (
    <FloatingBar>
      <CancelClubButton clubId={club.id} />
      <Button label="Review requests" className="flex-1" onPress={() => router.navigate('/profile')} />
    </FloatingBar>
  );
}
