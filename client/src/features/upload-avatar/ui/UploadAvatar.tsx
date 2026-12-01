import { Text, View } from 'react-native';
import { Camera, Upload } from 'lucide-react-native';
import type { User } from '@/entities/user';
import { colors } from '@/shared/theme';
import { Avatar, Button } from '@/shared/ui';
import { useUploadAvatar } from '../model/useUploadAvatar';

export function UploadAvatar({ user }: { user: User }) {
  const { pickAndUpload, isPending } = useUploadAvatar();
  return (
    <View className="items-center gap-2">
      <View>
        <Avatar name={user.name} uri={user.avatarUrl} size="xl" />
        <View className="absolute bottom-0.5 right-0 h-8 w-8 items-center justify-center rounded-pill border-2 border-white bg-primary-end">
          <Camera size={16} color={colors.white} />
        </View>
      </View>
      <Button label="Upload photo" variant="glass" icon={Upload} loading={isPending} onPress={pickAndUpload} />
      <Text className="text-caption text-muted">JPG or PNG, up to 5 MB</Text>
    </View>
  );
}
