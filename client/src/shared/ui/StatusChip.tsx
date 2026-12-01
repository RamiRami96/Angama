import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BadgeCheck, Check, Clock, Crown, Star, X, type LucideIcon } from 'lucide-react-native';
import { colors, gradientPoints, gradients } from '@/shared/theme';

export type StatusKind = 'approved' | 'pending' | 'declined' | 'organizer' | 'yourClub' | 'going';

type Look = { label: string; icon: LucideIcon; bg: string; text: string; color: string };

const looks: Record<StatusKind, Look> = {
  approved: { label: 'Approved', icon: Check, bg: 'bg-mint-tint', text: 'text-mint-text', color: colors.mint.text },
  pending: { label: 'Pending', icon: Clock, bg: 'bg-amber-tint', text: 'text-amber-text', color: colors.amber.text },
  declined: { label: 'Declined', icon: X, bg: 'bg-coral-tint', text: 'text-error-text', color: colors.error.text },
  organizer: { label: 'Organizer', icon: Crown, bg: '', text: 'text-ink', color: colors.ink.DEFAULT },
  yourClub: { label: 'Your club', icon: Star, bg: 'bg-primary-tint', text: 'text-primary-dark', color: colors.primary.dark },
  going: { label: "You're going", icon: BadgeCheck, bg: 'bg-mint-tint', text: 'text-mint-text', color: colors.mint.text },
};

export function StatusChip({ kind, onDark }: { kind: StatusKind; onDark?: boolean }) {
  const look = looks[kind];
  const Icon = look.icon;
  return (
    <View className={`h-7 flex-row items-center gap-1 self-start overflow-hidden rounded-pill px-2.5 ${onDark ? 'bg-white' : look.bg}`}>
      {kind === 'organizer' ? (
        <LinearGradient colors={gradients.amber} {...gradientPoints} style={{ position: 'absolute', inset: 0 }} />
      ) : null}
      <Icon size={14} color={look.color} strokeWidth={2.6} />
      <Text className={`text-caption font-bold ${look.text}`}>{look.label}</Text>
    </View>
  );
}
