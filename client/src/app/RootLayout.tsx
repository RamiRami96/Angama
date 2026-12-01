import './global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/shared/theme';
import { Providers } from './providers/Providers';
import { useRouteGuard } from './useRouteGuard';

function Routes() {
  useRouteGuard();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
  );
}

export function RootLayout() {
  return (
    <Providers>
      <StatusBar style="dark" />
      <Routes />
    </Providers>
  );
}
