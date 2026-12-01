import { View } from 'react-native';
import { Controller } from 'react-hook-form';
import { Banner, Button, FormCard, FormRow } from '@/shared/ui';
import { useLoginForm } from '../model/useLoginForm';

export function LoginForm() {
  const { control, errors, submit, isPending, banner } = useLoginForm();
  return (
    <View className="gap-4">
      <FormCard invalid={!!errors.email || !!errors.password}>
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
              placeholder="Your password"
              secureTextEntry
              autoComplete="current-password"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={errors.password?.message}
            />
          )}
        />
      </FormCard>
      {banner ? <Banner title={banner.title} messages={banner.messages} /> : null}
      <Button label="Log in" onPress={submit} loading={isPending} />
    </View>
  );
}
