import { useState } from 'react';
import { Alert, View } from 'react-native';
import { getErrorMessage } from '@/shared/lib';
import { Banner, Button, FormCard, FormRow } from '@/shared/ui';
import { useDeleteAccount } from '../model/useDeleteAccount';

export function DeleteAccountForm() {
  const [password, setPassword] = useState('');
  const remove = useDeleteAccount();

  const confirm = () =>
    Alert.alert('Delete your account?', 'Your club, requests and notifications will be removed. This cannot be undone.', [
      { text: 'Keep account', style: 'cancel' },
      { text: 'Delete account', style: 'destructive', onPress: () => remove.mutate(password) },
    ]);

  return (
    <View className="gap-4">
      <FormCard invalid={remove.isError}>
        <FormRow
          last
          label="Password"
          placeholder="Your password"
          secureTextEntry
          autoComplete="current-password"
          value={password}
          onChangeText={setPassword}
        />
      </FormCard>
      {remove.isError ? <Banner title="Couldn't delete the account" messages={[getErrorMessage(remove.error)]} /> : null}
      <Button label="Delete account" variant="danger" disabled={!password} loading={remove.isPending} onPress={confirm} />
    </View>
  );
}
