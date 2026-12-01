import { Tabs } from 'expo-router';
import { TabBar } from '@/widgets/tab-bar';

export function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="clubs" />
      <Tabs.Screen name="host" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
