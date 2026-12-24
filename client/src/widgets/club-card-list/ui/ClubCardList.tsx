import { View } from 'react-native';
import { SearchX } from 'lucide-react-native';
import { ClubCard, type Club } from '@/entities/club';
import { EmptyState, ErrorState, FadeInItem, PagedList, useFirstLoadAnimation } from '@/shared/ui';

type Props = {
  clubs: Club[] | undefined;
  isError: boolean;
  onRetry: () => void;
  onOpen: (club: Club) => void;
  onEndReached: () => void;
  isFetchingNext: boolean;
};

export function ClubCardList({ clubs, isError, onRetry, onOpen, onEndReached, isFetchingNext }: Props) {
  const animate = useFirstLoadAnimation(!!clubs?.length);

  if (isError) return <ErrorState title="Couldn't load clubs" onRetry={onRetry} />;
  if (clubs?.length === 0) {
    return <EmptyState icon={SearchX} title="No clubs found" message="Try another search or clear the filters." />;
  }
  return (
    <View className="-mx-5 -mt-4 flex-1">
      <PagedList
        data={clubs ?? []}
        keyExtractor={(club) => club.id}
        renderItem={(club, index) => (
          <FadeInItem index={index} enabled={animate}>
            <ClubCard club={club} onPress={() => onOpen(club)} />
          </FadeInItem>
        )}
        onEndReached={onEndReached}
        isFetchingNext={isFetchingNext}
        underTabBar
      />
    </View>
  );
}
