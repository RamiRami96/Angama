import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import type { User } from '@/entities/user';
import { Avatar, Button, GlassCard, StatusChip, Tag } from '@/shared/ui';

export function ProfileCard({ user }: { user: User }) {
  const router = useRouter();
  return (
    <GlassCard contentClassName="gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <Avatar name={user.name} uri={user.avatarUrl} size="lg" />
        <View className="flex-1 gap-0.5">
          <Text className="text-lead text-ink" numberOfLines={1}>{user.name}</Text>
          <Text className="text-small text-muted" numberOfLines={1}>{user.email}</Text>
          {user.role === 'organizer' ? <View className="mt-1"><StatusChip kind="organizer" /></View> : null}
        </View>
        <Button label="Edit" variant="glass" icon={Pencil} onPress={() => router.push('/edit-profile')} />
      </View>
      {user.interests.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {user.interests.map((interest) => (
            <Tag key={interest} label={interest} tone="tint" />
          ))}
        </View>
      ) : null}
    </GlassCard>
  );
}
