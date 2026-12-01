import { Text, View } from 'react-native';
import { WifiOff } from 'lucide-react-native';
import { colors } from '@/shared/theme';
import { Button } from './Button';

type Props = {
  title: string;
  message?: string;
  onRetry: () => void;
};

export function ErrorState({ title, message = 'Check your connection and try again.', onRetry }: Props) {
  return (
    <View role="alert" className="items-center gap-3 px-6 py-12">
      <View className="h-18 w-18 items-center justify-center rounded-pill bg-error-tint">
        <WifiOff size={32} color={colors.error.text} />
      </View>
      <Text className="text-center text-section text-ink">{title}</Text>
      <Text className="text-center text-body text-muted">{message}</Text>
      <Button label="Try again" onPress={onRetry} className="mt-2 self-center" />
    </View>
  );
}
