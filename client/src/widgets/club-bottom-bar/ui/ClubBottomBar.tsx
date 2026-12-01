import type { Club, ClubViewMode } from '@/entities/club';
import { GoingBar } from './GoingBar';
import { GuestBar } from './GuestBar';
import { HostBar } from './HostBar';

export function ClubBottomBar({ club, mode }: { club: Club; mode: ClubViewMode }) {
  if (mode === 'host') return <HostBar club={club} />;
  if (mode === 'going') return <GoingBar club={club} />;
  return <GuestBar club={club} />;
}
