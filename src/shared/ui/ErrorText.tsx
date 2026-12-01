import { Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { colors } from '@/shared/theme';

export function ErrorText({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" className="flex-row items-center gap-1.5 px-1">
      <AlertCircle size={14} color={colors.error.text} />
      <Text className="flex-1 text-caption text-error-text">{message}</Text>
    </View>
  );
}
