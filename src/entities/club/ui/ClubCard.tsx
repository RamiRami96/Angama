import { Text, View } from 'react-native';
import { Calendar, MapPin } from 'lucide-react-native';
import type { Club } from '@/shared/api';
import { colors, glassShadow } from '@/shared/theme';
import { AnimatedPressable, Avatar, GlassBackground } from '@/shared/ui';
import { formatClubWhen } from '../lib/formatClubDate';
import { getSeatsLeft, getSeatsText } from '../lib/getSeatsText';
import { ClubTypeChip } from './ClubTypeChip';

type Props = { club: Club; onPress: () => void };

export function ClubCard({ club, onPress }: Props) {
  const isFull = getSeatsLeft(club) === 0;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`${club.title}, ${formatClubWhen(club.startsAt)}, ${getSeatsText(club)}`}
      onPress={onPress}
      className="rounded-card"
      style={glassShadow}
    >
      <View className="gap-2.5 overflow-hidden rounded-card border border-glass-border p-4">
        <GlassBackground strong />
        <View className="flex-row items-center justify-between">
          <ClubTypeChip type={club.type} />
          {isFull ? (
            <View className="h-7 justify-center rounded-pill bg-ink-soft px-3">
              <Text className="text-caption font-semibold text-muted">Full</Text>
            </View>
          ) : (
            <Text className="text-caption font-semibold text-ink">{getSeatsText(club)}</Text>
          )}
        </View>
        <Text className="text-headline text-ink">{club.title}</Text>
        <View className="flex-row items-center gap-3.5">
          <View className="flex-row items-center gap-1.5">
            <Calendar size={16} color={colors.muted} />
            <Text className="text-small text-muted">{formatClubWhen(club.startsAt)}</Text>
          </View>
          <View className="flex-1 flex-row items-center gap-1.5">
            <MapPin size={16} color={colors.muted} />
            <Text numberOfLines={1} className="flex-1 text-small text-muted">{club.place}</Text>
          </View>
        </View>
        <View className="flex-row items-center gap-2">
          <Avatar name={club.organizer.name} size="sm" warm />
          <Text className="text-caption text-muted">Hosted by {club.organizer.name}</Text>
        </View>
      </View>
    </AnimatedPressable>
  );
}
