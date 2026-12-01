import { Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { colors } from '@/shared/theme';

type Props = { icon: LucideIcon; title: string; message?: string };

export function EmptyState({ icon: Icon, title, message }: Props) {
  return (
    <View className="items-center gap-2 px-6 py-12">
      <View className="h-18 w-18 items-center justify-center rounded-pill bg-primary-tint">
        <Icon size={32} color={colors.primary.dark} />
      </View>
      <Text className="text-center text-section text-ink">{title}</Text>
      {message ? <Text className="text-center text-body text-muted">{message}</Text> : null}
    </View>
  );
}
