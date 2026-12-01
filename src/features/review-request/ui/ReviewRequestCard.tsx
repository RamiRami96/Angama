import { View } from 'react-native';
import { useClub } from '@/entities/club';
import { RequestCard, type JoinRequest } from '@/entities/join-request';
import { Button } from '@/shared/ui';
import { useReviewRequest } from '../model/useReviewRequest';

type Props = { request: JoinRequest; className?: string };

export function ReviewRequestCard({ request, className }: Props) {
  const review = useReviewRequest();
  const club = useClub(request.clubId);
  const pendingStatus = review.isPending ? review.variables?.status : undefined;

  const send = (status: 'approved' | 'declined') =>
    review.mutate({
      requestId: request.id,
      clubId: request.clubId,
      status,
      userName: request.user.name,
      clubTitle: club.data?.title ?? 'your club',
    });

  return (
    <RequestCard
      request={request}
      className={className}
      footer={
        <View className="flex-row gap-2.5">
          <Button compact label="Approve" className="flex-1" loading={pendingStatus === 'approved'} disabled={review.isPending} onPress={() => send('approved')} />
          <Button label="Decline" variant="glass" className="flex-1" loading={pendingStatus === 'declined'} disabled={review.isPending} onPress={() => send('declined')} />
        </View>
      }
    />
  );
}
