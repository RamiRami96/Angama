import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Application } from '@/shared/api';
import { GlassCard, StatusChip } from '@/shared/ui';

type Props = {
  application: Application;
  when: string;
  onPress: () => void;
  footer?: ReactNode;
};

export function ApplicationCard({ application, when, onPress, footer }: Props) {
  return (
    <GlassCard contentClassName="gap-2.5 p-3.5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${application.club.title}, ${application.status}`}
        onPress={onPress}
        className="min-h-11 flex-row items-center gap-3"
      >
        <View className="flex-1 gap-0.5">
          <Text className="text-body font-bold text-ink" numberOfLines={2}>{application.club.title}</Text>
          <Text className="text-small text-muted" numberOfLines={1}>{when}</Text>
        </View>
        <StatusChip kind={application.status} />
      </Pressable>
      {footer}
    </GlassCard>
  );
}
