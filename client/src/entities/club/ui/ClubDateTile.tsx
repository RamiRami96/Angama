import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { gradientPoints, gradients } from '@/shared/theme';
import { getDateTile } from '../lib/formatClubDate';

export function ClubDateTile({ startsAt }: { startsAt: string }) {
  const { day, month } = getDateTile(startsAt);
  return (
    <View className="h-15 w-14 items-center justify-center overflow-hidden rounded-chip">
      <LinearGradient colors={gradients.primary} {...gradientPoints} style={{ position: 'absolute', inset: 0 }} />
      <Text className="text-headline font-extrabold text-white">{day}</Text>
      <Text className="text-caption font-semibold text-white">{month}</Text>
    </View>
  );
}
