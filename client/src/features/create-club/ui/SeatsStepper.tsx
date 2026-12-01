import { Pressable, Text, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { colors } from '@/shared/theme';
import { stepSeats } from '../lib/toCreateClubInput';
import { SEATS_MAX, SEATS_MIN } from '../model/schema';

type Props = { value: number; onChange: (value: number) => void };

export function SeatsStepper({ value, onChange }: Props) {
  const step = (delta: number) => onChange(stepSeats(value, delta, SEATS_MIN, SEATS_MAX));
  return (
    <View className="flex-1 gap-1.5">
      <Text className="px-1 text-small font-semibold text-ink">Seats</Text>
      <View className="h-13 flex-row items-center justify-between rounded-input border border-line-input bg-white/70">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fewer seats"
          disabled={value <= SEATS_MIN}
          onPress={() => step(-1)}
          className={`h-full w-12 items-center justify-center ${value <= SEATS_MIN ? 'opacity-40' : ''}`}
        >
          <Minus size={22} color={colors.primary.end} />
        </Pressable>
        <Text accessibilityLiveRegion="polite" className="text-body font-bold text-ink">{value}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More seats"
          disabled={value >= SEATS_MAX}
          onPress={() => step(1)}
          className={`h-full w-12 items-center justify-center ${value >= SEATS_MAX ? 'opacity-40' : ''}`}
        >
          <Plus size={22} color={colors.primary.end} />
        </Pressable>
      </View>
    </View>
  );
}
