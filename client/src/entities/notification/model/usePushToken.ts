import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { forgetPushToken, registerPushToken } from '@/shared/api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

const projectId = Constants.expoConfig?.extra?.eas?.projectId;

async function getPushToken(): Promise<string | null> {
  if (!Device.isDevice || !projectId) {
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  let { status } = await Notifications.getPermissionsAsync();

  if (status !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }

  if (status !== 'granted') {
    return null;
  }

  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

export async function forgetThisPhone() {
  if (!Device.isDevice || !projectId) {
    return;
  }

  try {
    await forgetPushToken((await Notifications.getExpoPushTokenAsync({ projectId })).data);
  } catch {}
}

export function usePushToken() {
  useEffect(() => {
    getPushToken()
      .then((token) => (token ? registerPushToken(token) : undefined))
      .catch(() => undefined);
  }, []);
}
