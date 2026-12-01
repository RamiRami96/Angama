import { Text, View } from 'react-native';
import { Drama, Mic } from 'lucide-react-native';
import type { ClubType } from '@/shared/api';
import { colors } from '@/shared/theme';

type Props = {
  type: ClubType;
  onDark?: boolean;
};

const looks = {
  speaking: { label: 'Speaking club', icon: Mic, bg: 'bg-primary-tint', text: 'text-primary-dark', color: colors.primary.dark },
  game: { label: 'Social game', icon: Drama, bg: 'bg-coral-tint', text: 'text-coral-text', color: colors.coral.text },
};

export function ClubTypeChip({ type, onDark }: Props) {
  const look = looks[type];
  const Icon = look.icon;
  const box = onDark ? 'border border-white/50 bg-white/20' : look.bg;
  return (
    <View className={`h-7 flex-row items-center gap-1.5 self-start rounded-pill px-3 ${box}`}>
      <Icon size={14} color={onDark ? colors.white : look.color} />
      <Text className={`text-caption font-semibold ${onDark ? 'text-white' : look.text}`}>{look.label}</Text>
    </View>
  );
}
