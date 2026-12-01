import { Text, View } from 'react-native';
import { Controller, type Control, type FieldErrors } from 'react-hook-form';
import { INTERESTS } from '@/shared/lib';
import { ChipGroup, FormCard, FormRow } from '@/shared/ui';
import type { EditProfileValues } from '../model/schema';

type Props = { control: Control<EditProfileValues>; errors: FieldErrors<EditProfileValues> };

export function EditProfileForm({ control, errors }: Props) {
  return (
    <View className="gap-4">
      <FormCard invalid={!!errors.name || !!errors.email || !!errors.city}>
        <Controller
          control={control}
          name="name"
          render={({ field }) => (
            <FormRow label="Name" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.name?.message} />
          )}
        />
        <Controller
          control={control}
          name="email"
          render={({ field }) => (
            <FormRow
              label="Email"
              keyboardType="email-address"
              autoCapitalize="none"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.email?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="city"
          render={({ field }) => (
            <FormRow last label="City" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.city?.message} />
          )}
        />
      </FormCard>
      <View className="gap-2">
        <Text className="px-1 text-small font-semibold text-ink">Your interests</Text>
        <Controller
          control={control}
          name="interests"
          render={({ field }) => (
            <ChipGroup options={INTERESTS} value={field.value} onChange={field.onChange} error={errors.interests?.message} />
          )}
        />
      </View>
    </View>
  );
}
