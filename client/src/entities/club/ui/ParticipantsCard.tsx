import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { User } from 'lucide-react-native';
import type { Club } from '@/shared/api';
import { colors, gradientPoints, gradients } from '@/shared/theme';
import { GlassCard } from '@/shared/ui';
import { getSeatsPercent } from '../lib/getSeatsText';

const MAX_AVATARS = 5;

export function ParticipantsCard({ club }: { club: Club }) {
  const shown = Math.min(club.seatsTaken, MAX_AVATARS);
  const extra = club.seatsTaken - shown;
  return (
    <GlassCard contentClassName="gap-3 p-4">
      <Text accessibilityRole="header" className="text-body font-bold text-ink">Participants</Text>
      <Text className="text-small text-muted">{club.seatsTaken} of {club.seatsTotal} seats taken</Text>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: club.seatsTotal, now: club.seatsTaken }}
        className="h-2.5 overflow-hidden rounded-pill bg-ink-soft"
      >
        <View className="h-full overflow-hidden rounded-pill" style={{ width: `${getSeatsPercent(club)}%` }}>
          <LinearGradient colors={gradients.primary} {...gradientPoints} style={{ flex: 1 }} />
        </View>
      </View>
      {club.seatsTaken > 0 ? (
        <View className="flex-row items-center pl-2">
          {Array.from({ length: shown }, (_, i) => (
            <View key={i} className="-ml-2 h-9 w-9 items-center justify-center rounded-pill border-2 border-white bg-primary-tint">
              <User size={18} color={colors.primary.dark} />
            </View>
          ))}
          {extra > 0 ? (
            <View className="-ml-2 h-9 min-w-9 items-center justify-center rounded-pill border-2 border-white bg-white px-2">
              <Text className="text-caption font-bold text-primary-dark">+{extra}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </GlassCard>
  );
}
