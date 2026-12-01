import { Text, View } from 'react-native';
import { Controller } from 'react-hook-form';
import { Banner, Button, ChipGroup, FormCard, FormRow } from '@/shared/ui';
import { INTERESTS } from '@/shared/lib';
import { useRegisterForm } from '../model/useRegisterForm';

export function RegisterForm() {
  const { control, errors, submit, isPending, banner } = useRegisterForm();
  const invalid = !!errors.name || !!errors.email || !!errors.password;
  return (
    <View className="gap-4">
      <FormCard invalid={invalid}>
        <Controller
          control={control}
          name="name"
          render={({ field }) => (
            <FormRow
              label="Name"
              placeholder="Your name"
              autoComplete="name"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.name?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="email"
          render={({ field }) => (
            <FormRow
              label="Email"
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.email?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field }) => (
            <FormRow
              last
              label="Password"
              placeholder="8+ characters"
              secureTextEntry
              autoComplete="new-password"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.password?.message}
            />
          )}
        />
      </FormCard>
      {banner ? <Banner title={banner.title} messages={banner.messages} /> : null}
      <View className="gap-2">
        <Text className="text-small font-semibold text-ink">Choose your interests</Text>
        <Controller
          control={control}
          name="interests"
          render={({ field }) => (
            <ChipGroup
              options={INTERESTS}
              value={field.value}
              onChange={field.onChange}
              error={errors.interests?.message}
            />
          )}
        />
      </View>
      <Button label="Create account" onPress={submit} loading={isPending} />
    </View>
  );
}
