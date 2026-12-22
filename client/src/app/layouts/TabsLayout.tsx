import { Tabs } from 'expo-router';
import { usePushToken } from '@/entities/notification';
import { TabBar } from '@/widgets/tab-bar';

export function TabsLayout() {
  usePushToken();

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="clubs" />
      <Tabs.Screen name="host" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
