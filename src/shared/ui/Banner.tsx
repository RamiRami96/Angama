import { Text, View } from 'react-native';
import { AlertCircle, type LucideIcon } from 'lucide-react-native';
import { colors } from '@/shared/theme';

type Props = {
  title: string;
  messages?: string[];
  icon?: LucideIcon;
};

export function Banner({ title, messages = [], icon: Icon = AlertCircle }: Props) {
  return (
    <View
      role="alert"
      className="gap-1.5 rounded-input border border-error-border bg-error-tint px-3.5 py-3"
    >
      <View className="flex-row items-center gap-2">
        <Icon size={18} color={colors.error.text} strokeWidth={2.4} />
        <Text className="flex-1 text-small font-bold text-error-text">{title}</Text>
      </View>
      {messages.map((m) => (
        <Text key={m} className="text-small text-error-text">{m}</Text>
      ))}
    </View>
  );
}
