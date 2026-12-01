import { LogOut } from 'lucide-react-native';
import { clearToken } from '@/shared/api';
import { Button } from '@/shared/ui';

export function LogOutButton() {
  return <Button label="Log out" variant="danger" icon={LogOut} onPress={clearToken} />;
}
