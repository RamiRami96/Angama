import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Club } from '@/shared/api';
import { gradientPoints, gradients, primaryShadow } from '@/shared/theme';
import { formatClubWhen } from '../lib/formatClubDate';
import { ClubTypeChip } from './ClubTypeChip';

export function ClubSummaryCard({ club }: { club: Club }) {
  return (
    <View className="rounded-card" style={primaryShadow}>
      <View className="gap-2 overflow-hidden rounded-card p-4">
        <LinearGradient colors={gradients.primary} {...gradientPoints} style={{ position: 'absolute', inset: 0 }} />
        <ClubTypeChip type={club.type} onDark />
        <Text className="text-headline text-white">{club.title}</Text>
        <Text className="text-small text-white">
          {formatClubWhen(club.startsAt)} · {club.place} · Hosted by {club.organizer.name}
        </Text>
      </View>
    </View>
  );
}
