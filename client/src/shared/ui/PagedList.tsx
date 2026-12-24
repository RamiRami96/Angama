import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { colors } from '@/shared/theme';

type Props<T> = {
  data: T[];
  keyExtractor: (item: T) => string;
  renderItem: (item: T, index: number) => ReactElement;
  onEndReached: () => void;
  isFetchingNext: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  underTabBar?: boolean;
};

export function PagedList<T>({ data, keyExtractor, renderItem, onEndReached, isFetchingNext, onRefresh, isRefreshing, underTabBar }: Props<T>) {
  return (
    <FlatList
      data={data}
      keyExtractor={keyExtractor}
      renderItem={({ item, index }) => renderItem(item, index)}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.4}
      onRefresh={onRefresh}
      refreshing={isRefreshing ?? false}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerClassName={`gap-3 px-5 pt-4 ${underTabBar ? 'pb-32' : 'pb-12'}`}
      ListFooterComponent={
        isFetchingNext ? (
          <View className="items-center py-4">
            <ActivityIndicator color={colors.primary.dark} />
          </View>
        ) : undefined
      }
    />
  );
}
