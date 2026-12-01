import { useQuery } from '@tanstack/react-query';
import { getMyApplications } from '@/shared/api';
import { applicationKeys } from './keys';

export function useMyApplications() {
  return useQuery({ queryKey: applicationKeys.mine(), queryFn: getMyApplications });
}

export function useMyApplicationFor(clubId: string) {
  const { data } = useMyApplications();
  return data?.find((application) => application.club.id === clubId);
}
