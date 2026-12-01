import { Text, View } from 'react-native';
import { Info } from 'lucide-react-native';
import { colors } from '@/shared/theme';

export function OrganizerNotice() {
  return (
    <View className="flex-row items-start gap-2.5 rounded-input border border-glass-border bg-amber-tint px-4 py-3.5">
      <Info size={20} color={colors.amber.text} />
      <Text className="flex-1 text-small text-amber-text">
        Creating your first club makes you an organizer. You can then manage requests from your dashboard.
      </Text>
    </View>
  );
}
