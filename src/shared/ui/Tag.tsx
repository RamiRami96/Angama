import { Text, View } from 'react-native';

type Props = {
  label: string;
  tone?: 'glass' | 'tint';
};

export function Tag({ label, tone = 'glass' }: Props) {
  const box = tone === 'tint' ? 'h-8 bg-primary-tint' : 'h-8 border border-line-chip bg-glass-fill';
  const text = tone === 'tint' ? 'text-primary-dark font-semibold' : 'text-ink font-medium';
  return (
    <View className={`justify-center rounded-chip px-3.5 ${box}`}>
      <Text className={`text-small ${text}`}>{label}</Text>
    </View>
  );
}
