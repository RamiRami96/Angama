import { LogOut } from 'lucide-react-native';
import { forgetThisPhone } from '@/entities/notification';
import { clearToken } from '@/shared/api';
import { Button } from '@/shared/ui';

async function logOut() {
  await forgetThisPhone();
  await clearToken();
}

export function LogOutButton() {
  return <Button label="Log out" variant="danger" icon={LogOut} onPress={logOut} />;
}
