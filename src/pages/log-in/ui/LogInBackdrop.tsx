import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { loginGradient } from '@/shared/theme';

export function LogInBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={loginGradient} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <View className="absolute left-7 top-24 h-32 w-44 rounded-card-lg border border-glass-border bg-white/25" />
      <View className="absolute left-44 top-40 h-28 w-36 rounded-card-lg border border-glass-border bg-coral/50" />
      <View className="absolute right-8 top-20 h-12 w-14 rounded-input border border-glass-border bg-amber/60" />
    </View>
  );
}
