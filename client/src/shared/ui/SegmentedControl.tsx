import { Pressable, Text, View } from 'react-native';
import { GlassBackground } from './GlassBackground';

type Props<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

export function SegmentedControl<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <View accessibilityRole="tablist" className="flex-row gap-1 overflow-hidden rounded-group border border-glass-border p-1">
      <GlassBackground />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            className={`h-11 flex-1 items-center justify-center rounded-input ${active ? 'bg-white' : ''}`}
          >
            <Text className={`text-small font-semibold ${active ? 'text-ink' : 'text-muted'}`}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
