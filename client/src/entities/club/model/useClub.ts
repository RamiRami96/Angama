import { useQuery } from '@tanstack/react-query';
import { getClub } from '@/shared/api';
import { clubKeys } from './keys';

export function useClub(id: string) {
  return useQuery({ queryKey: clubKeys.detail(id), queryFn: () => getClub(id) });
}
