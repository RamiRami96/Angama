import { useQuery } from '@tanstack/react-query';
import { getMe } from '@/shared/api';
import { userKeys } from './keys';

export function useMe() {
  return useQuery({ queryKey: userKeys.me(), queryFn: getMe });
}
