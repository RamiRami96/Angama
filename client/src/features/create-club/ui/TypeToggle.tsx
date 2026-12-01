import { Pressable, Text, View } from 'react-native';
import { Drama, Mic } from 'lucide-react-native';
import type { ClubType } from '@/shared/api';
import { colors } from '@/shared/theme';

type Props = { value: ClubType; onChange: (value: ClubType) => void };

const options = [
  { value: 'speaking', label: 'Speaking club', icon: Mic },
  { value: 'game', label: 'Social game', icon: Drama },
] as const;

export function TypeToggle({ value, onChange }: Props) {
  return (
    <View className="gap-1.5">
      <Text className="px-1 text-small font-semibold text-ink">Type</Text>
      <View accessibilityRole="radiogroup" className="flex-row gap-2.5">
        {options.map((option) => {
          const active = option.value === value;
          const Icon = option.icon;
          const color = active ? colors.primary.dark : colors.ink.DEFAULT;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => onChange(option.value)}
              className={`h-14 flex-1 flex-row items-center justify-center gap-2 rounded-input ${
                active ? 'border-2 border-primary-end bg-primary-tint' : 'border border-line-input bg-white/70'
              }`}
            >
              <Icon size={18} color={color} />
              <Text className={`text-small font-semibold ${active ? 'text-primary-dark' : 'text-ink'}`}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
