import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors } from '@/shared/theme';
import { ErrorText } from './ErrorText';

type Props = TextInputProps & { label: string; last?: boolean; error?: string };

export function FormRow({ label, last, error, ...rest }: Props) {
  const line = last ? '' : 'border-b border-line-hair';
  return (
    <View className={line}>
      <View className="h-13 flex-row items-center gap-3 px-4">
        <Text className="w-20 text-small font-semibold leading-none text-ink">{label}</Text>
        <TextInput
          {...rest}
          accessibilityLabel={label}
          placeholderTextColor={colors.placeholder}
          className="h-full flex-1 text-body leading-tight text-ink"
        />
      </View>
      {error ? <View className="px-3 pb-2"><ErrorText message={error} /></View> : null}
    </View>
  );
}
