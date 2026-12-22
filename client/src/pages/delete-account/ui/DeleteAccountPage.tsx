import { Text } from 'react-native';
import { DeleteAccountForm } from '@/features/delete-account';
import { Screen, ScreenHeader } from '@/shared/ui';

export function DeleteAccountPage() {
  return (
    <Screen contentClassName="gap-5" header={<ScreenHeader title="Delete account" />}>
      <Text className="px-1 text-body text-muted">
        This removes your profile, your club with its requests, your own requests, notifications and photo. Enter your password to confirm.
      </Text>
      <DeleteAccountForm />
    </Screen>
  );
}
