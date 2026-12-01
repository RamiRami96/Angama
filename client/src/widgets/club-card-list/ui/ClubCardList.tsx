import { View } from 'react-native';
import { SearchX } from 'lucide-react-native';
import { ClubCard, type Club } from '@/entities/club';
import { EmptyState, ErrorState, FadeInItem, useFirstLoadAnimation } from '@/shared/ui';

type Props = {
  clubs: Club[] | undefined;
  isError: boolean;
  onRetry: () => void;
  onOpen: (club: Club) => void;
};

export function ClubCardList({ clubs, isError, onRetry, onOpen }: Props) {
  const animate = useFirstLoadAnimation(!!clubs?.length);

  if (isError) return <ErrorState title="Couldn't load clubs" onRetry={onRetry} />;
  if (clubs?.length === 0) {
    return <EmptyState icon={SearchX} title="No clubs found" message="Try another search or clear the filters." />;
  }
  return (
    <View className="gap-3">
      {clubs?.map((club, index) => (
        <FadeInItem key={club.id} index={index} enabled={animate}>
          <ClubCard club={club} onPress={() => onOpen(club)} />
        </FadeInItem>
      ))}
    </View>
  );
}
