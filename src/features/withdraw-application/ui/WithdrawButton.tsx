import { Button } from '@/shared/ui';
import { useWithdrawApplication } from '../model/useWithdrawApplication';

type Props = {
  applicationId: string;
  clubId: string;
  message: string;
  className?: string;
};

export function WithdrawButton({ applicationId, clubId, message, className }: Props) {
  const withdraw = useWithdrawApplication();
  return (
    <Button
      label="Withdraw"
      variant="glass"
      className={className}
      loading={withdraw.isPending}
      onPress={() => withdraw.mutate({ applicationId, clubId, message })}
    />
  );
}
