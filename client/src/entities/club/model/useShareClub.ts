import { Share } from 'react-native';
import type { Club } from '@/shared/api';
import { formatClubWhen } from '../lib/formatClubDate';

export function useShareClub(club: Club | undefined) {
  return () => {
    if (club) Share.share({ message: `${club.title}, ${formatClubWhen(club.startsAt)}, ${club.place}` });
  };
}
