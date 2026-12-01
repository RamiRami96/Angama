import { Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { Club } from '@/entities/club';
import { LeaveClubButton } from '@/features/leave-club';
import { colors } from '@/shared/theme';
import { FloatingBar } from '@/shared/ui';

export function GoingBar({ club }: { club: Club }) {
  return (
    <FloatingBar>
      <View className="flex-1 flex-row items-center gap-2.5 pl-3">
        <View className="h-9 w-9 items-center justify-center rounded-pill bg-success">
          <Check size={18} color={colors.white} strokeWidth={2.8} />
        </View>
        <View className="flex-1">
          <Text className="text-body font-bold text-ink">You're going</Text>
          <Text className="text-caption text-muted" numberOfLines={1}>Approved by {club.organizer.name}</Text>
        </View>
      </View>
      <LeaveClubButton clubId={club.id} />
    </FloatingBar>
  );
}
