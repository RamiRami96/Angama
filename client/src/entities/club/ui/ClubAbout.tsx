import { Text, View } from 'react-native';
import type { Club } from '@/shared/api';
import { Tag } from '@/shared/ui';

export function ClubAbout({ club }: { club: Club }) {
  return (
    <View className="gap-3">
      <View className="gap-1.5 px-1">
        <Text accessibilityRole="header" className="text-body font-bold text-ink">About this club</Text>
        <Text className="text-small text-muted">{club.description}</Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {club.interests.map((interest) => (
          <Tag key={interest} label={interest} />
        ))}
      </View>
    </View>
  );
}
