import { Text, View } from 'react-native';
import { User } from 'lucide-react-native';
import { colors } from '@/shared/theme';
import { GlassCard } from '@/shared/ui';

export function ProfileSharedCard() {
  return (
    <GlassCard contentClassName="flex-row items-center gap-3 px-3.5 py-3">
      <View className="h-11 w-11 items-center justify-center rounded-pill bg-primary-tint">
        <User size={22} color={colors.primary.dark} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-body font-semibold text-ink">Your profile is shared</Text>
        <Text className="text-caption text-muted">The organizer sees your name, photo and interests.</Text>
      </View>
    </GlassCard>
  );
}
