import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { BlurView } from 'expo-blur';
import { StyleSheet } from 'react-native';
import { LoginForm } from '@/features/auth-login';
import { glass } from '@/shared/theme';
import { LogInBackdrop } from './LogInBackdrop';

export function LogInPage() {
  return (
    <View className="flex-1 bg-primary-end">
      <LogInBackdrop />
      <KeyboardAvoidingView className="flex-1 justify-end" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="flex-1 justify-center gap-2 px-7">
          <Text accessibilityRole="header" className="text-display text-white">äñgämä</Text>
          <Text className="text-body text-white">Speaking clubs and social games, near you.</Text>
        </View>
        <View className="overflow-hidden rounded-t-sheet border-t border-glass-border px-5 pb-10 pt-7">
          <BlurView intensity={glass.blurIntensity} tint="light" style={StyleSheet.absoluteFill} />
          <View className="absolute inset-0 bg-glass-strong" />
          <View className="gap-4">
            <Text className="text-section text-ink">Log in</Text>
            <LoginForm />
            <View className="flex-row items-center justify-center">
              <Text className="text-small text-muted">New here?</Text>
              <Link href="/sign-up" asChild>
                <Pressable accessibilityRole="link" className="min-h-11 justify-center px-1.5">
                  <Text className="text-small font-semibold text-primary-end">Create an account</Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
