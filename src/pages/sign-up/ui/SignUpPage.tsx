import { Pressable, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { RegisterForm } from '@/features/auth-register';
import { Screen, Wordmark } from '@/shared/ui';

export function SignUpPage() {
  return (
    <Screen contentClassName="gap-4 pt-2">
      <Wordmark size="lg" />
      <View className="gap-1.5">
        <Text accessibilityRole="header" className="text-title text-ink">Create your account</Text>
        <Text className="text-body text-placeholder">Join speaking clubs and social games near you.</Text>
      </View>
      <RegisterForm />
      <Text className="text-center text-small text-placeholder">
        Already have an account?{' '}
        <Link href="/log-in" asChild>
                <Text className="font-semibold text-primary-end">Log in</Text>
              </Link>
      </Text>
    </Screen>
  );
}
