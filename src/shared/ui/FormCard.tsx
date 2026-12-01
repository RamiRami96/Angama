import type { ReactNode } from 'react';
import { View } from 'react-native';
import { glassShadow } from '@/shared/theme';

export function FormCard({ children, invalid }: { children: ReactNode; invalid?: boolean }) {
  const border = invalid ? 'border-2 border-error' : 'border border-line-input';
  return (
    <View className="rounded-group" style={glassShadow}>
      <View className={`overflow-hidden rounded-group bg-white/70 ${border}`}>{children}</View>
    </View>
  );
}
