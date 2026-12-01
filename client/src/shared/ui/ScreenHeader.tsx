import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { useGoBack } from '@/shared/lib';
import { IconButton } from './IconButton';

type Props = {
  title?: string;
  right?: ReactNode;
};

export function ScreenHeader({ title, right }: Props) {
  const goBack = useGoBack();
  return (
    <View className="h-11 flex-row items-center justify-between">
      <IconButton icon={ChevronLeft} label="Back" onPress={goBack} />
      {title ? <Text accessibilityRole="header" className="text-body font-semibold text-ink">{title}</Text> : null}
      <View className="h-11 w-11">{right}</View>
    </View>
  );
}
