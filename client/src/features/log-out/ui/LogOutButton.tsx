import { LogOut } from 'lucide-react-native';
import { forgetThisPhone } from '@/entities/notification';
import { clearToken } from '@/shared/api';
import { Button, useToast } from '@/shared/ui';

export function LogOutButton() {
  const toast = useToast();

  const logOut = async () => {
    await forgetThisPhone();
    toast.hide(); // its Retry would run for the next person who logs in
    await clearToken();
  };

  return <Button label="Log out" variant="danger" icon={LogOut} onPress={logOut} />;
}
