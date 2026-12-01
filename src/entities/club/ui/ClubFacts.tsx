import { Text, View } from 'react-native';
import type { Club } from '@/shared/api';
import { glassShadow } from '@/shared/theme';
import { GlassBackground } from '@/shared/ui';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 rounded-card" style={glassShadow}>
      <View className="gap-0.5 overflow-hidden rounded-card border border-glass-border px-3.5 py-3">
        <GlassBackground strong />
        <Text className="text-caption font-semibold text-muted">{label}</Text>
        <Text className="text-body font-bold text-ink" numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

export function ClubFacts({ club }: { club: Club }) {
  return (
    <View className="flex-row gap-2.5">
      <Fact label="Language" value={club.language} />
      <Fact label="Level" value={club.level} />
      <Fact label="Seats taken" value={`${club.seatsTaken} / ${club.seatsTotal}`} />
    </View>
  );
}
