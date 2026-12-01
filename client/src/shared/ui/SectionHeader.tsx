import { Pressable, Text, View } from 'react-native';

type Props = {
  title: string;
  sub?: boolean;
  action?: { label: string; onPress: () => void };
};

export function SectionHeader({ title, sub, action }: Props) {
  const size = sub ? 'text-small font-bold text-muted' : 'text-section text-ink';
  return (
    <View className="min-h-8 flex-row items-center justify-between px-1">
      <Text accessibilityRole="header" className={size}>{title}</Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} className="min-h-11 justify-center pl-3">
          <Text className="text-small font-bold text-primary-dark">{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
