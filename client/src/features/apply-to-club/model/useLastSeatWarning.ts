import { useEffect } from 'react';
import { getSeatsLeft, type Club } from '@/entities/club';
import { useToast } from '@/shared/ui';

export function useLastSeatWarning(club: Club | undefined) {
  const toast = useToast();
  const isLastSeat = !!club && club.myStatus === 'none' && getSeatsLeft(club) === 1;

  useEffect(() => {
    if (isLastSeat) {
      toast.show({ kind: 'warning', title: 'Only 1 seat left', message: 'Apply now to keep your place.' });
    }
  }, [isLastSeat]);
}
