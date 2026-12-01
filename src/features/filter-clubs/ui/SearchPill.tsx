import { TextInput, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { colors, glassShadow } from '@/shared/theme';
import { GlassBackground } from '@/shared/ui';

type Props = { value: string; onChangeText: (value: string) => void };

export function SearchPill({ value, onChangeText }: Props) {
  return (
    <View className="rounded-pill" style={glassShadow}>
      <View className="h-13 flex-row items-center gap-3 overflow-hidden rounded-pill border border-line-input px-4">
        <GlassBackground />
        <Search size={22} color={colors.muted} />
        <TextInput
          accessibilityLabel="Search clubs"
          placeholder="Search clubs"
          placeholderTextColor={colors.placeholder}
          returnKeyType="search"
          autoCorrect={false}
          value={value}
          onChangeText={onChangeText}
          className="h-full flex-1 text-body text-ink"
        />
      </View>
    </View>
  );
}
