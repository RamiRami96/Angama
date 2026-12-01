import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { glass } from '@/shared/theme';

export function GlassBackground({ strong }: { strong?: boolean }) {
  if (Platform.OS === 'android') {
    return <View pointerEvents="none" className="absolute inset-0 bg-glass-fillAndroid" />;
  }
  return (
    <>
      <BlurView
        pointerEvents="none"
        intensity={glass.blurIntensity}
        tint="light"
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" className={`absolute inset-0 ${strong ? 'bg-glass-strong' : 'bg-glass-fill'}`} />
    </>
  );
}
