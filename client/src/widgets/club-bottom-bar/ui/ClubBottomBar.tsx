import type { Club, ClubViewMode } from '@/entities/club';
import { GoingBar } from './GoingBar';
import { GuestBar } from './GuestBar';
import { HostBar } from './HostBar';

type Props = { club: Club; mode: ClubViewMode; aboveTabBar?: boolean };

export function ClubBottomBar({ club, mode, aboveTabBar }: Props) {
  if (mode === 'host') return <HostBar club={club} aboveTabBar={aboveTabBar} />;
  if (mode === 'going') return <GoingBar club={club} />;
  return <GuestBar club={club} />;
}
