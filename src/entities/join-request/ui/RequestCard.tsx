import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { JoinRequest } from '@/shared/api';
import { Avatar, GlassCard } from '@/shared/ui';

type Props = {
  request: JoinRequest;
  footer?: ReactNode;
  className?: string;
};

export function RequestCard({ request, footer, className }: Props) {
  const { user, message } = request;
  return (
    <GlassCard className={className} contentClassName="gap-2.5 p-3.5">
      <View className="flex-row items-center gap-3">
        <Avatar name={user.name} size="md" warm />
        <View className="flex-1">
          <Text className="text-body font-bold text-ink" numberOfLines={1}>{user.name}</Text>
          <Text className="text-caption text-muted" numberOfLines={1}>{user.interests.join(', ')}</Text>
        </View>
      </View>
      {message ? <Text className="text-small text-ink">“{message}”</Text> : null}
      {footer}
    </GlassCard>
  );
}
