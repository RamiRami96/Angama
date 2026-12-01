import type { ReactNode } from 'react';
import type { Club } from '@/shared/api';
import { ListRow } from '@/shared/ui';
import { formatClubDayTime } from '../lib/formatClubDate';
import { ClubDateTile } from './ClubDateTile';

type Props = { club: Club; trailing?: ReactNode; onPress?: () => void };

export function ClubRow({ club, trailing, onPress }: Props) {
  return (
    <ListRow
      title={club.title}
      subtitle={`${formatClubDayTime(club.startsAt)} · ${club.place}`}
      leading={<ClubDateTile startsAt={club.startsAt} />}
      trailing={trailing}
      onPress={onPress}
    />
  );
}
