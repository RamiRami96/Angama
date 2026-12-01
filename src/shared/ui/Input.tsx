import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors } from '@/shared/theme';
import { ErrorText } from './ErrorText';

type Props = TextInputProps & { label: string; error?: string; hint?: string };

export function Input({ label, error, hint, multiline, ...rest }: Props) {
  const border = error ? 'border-2 border-error' : 'border border-line-input';
  const height = multiline ? 'min-h-24 py-3' : 'h-13';
  return (
    <View className="gap-1.5">
      <View className="flex-row justify-between px-1">
        <Text className="flex-1 text-small font-semibold text-ink">{label}</Text>
        {hint ? <Text className="text-small text-muted">{hint}</Text> : null}
      </View>
      <TextInput
        {...rest}
        multiline={multiline}
        accessibilityLabel={label}
        placeholderTextColor={colors.placeholder}
        textAlignVertical={multiline ? 'top' : 'center'}
        className={`rounded-input bg-white/70 px-4 text-body text-ink ${height} ${border}`}
      />
      <ErrorText message={error} />
    </View>
  );
}
