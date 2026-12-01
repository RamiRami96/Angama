import { Text, View } from 'react-native';
import type { Club } from '@/shared/api';
import { Avatar, GlassCard } from '@/shared/ui';

export function OrganizerCard({ club }: { club: Club }) {
  return (
    <GlassCard contentClassName="flex-row items-center gap-3 px-4 py-3.5">
      <Avatar name={club.organizer.name} size="md" warm />
      <View>
        <Text className="text-body font-semibold text-ink">{club.organizer.name}</Text>
        <Text className="text-caption text-muted">Organizer</Text>
      </View>
    </GlassCard>
  );
}
