import type { ReactNode } from 'react';
import { View } from 'react-native';

export function SkeletonGroup({ label, children, className = 'gap-3' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <View accessible accessibilityLabel={label} accessibilityState={{ busy: true }} className={className}>
      {children}
    </View>
  );
}
