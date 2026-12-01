import { View } from 'react-native';
import { toggleItem } from '@/shared/lib';
import { Chip } from './Chip';
import { ErrorText } from './ErrorText';

type Props = {
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
};

export function ChipGroup({ options, value, onChange, error }: Props) {
  return (
    <View className="gap-1.5">
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => (
          <Chip
            key={option}
            label={option}
            selected={value.includes(option)}
            onPress={() => onChange(toggleItem(value, option))}
          />
        ))}
      </View>
      <ErrorText message={error} />
    </View>
  );
}
