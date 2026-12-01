import * as SecureStore from 'expo-secure-store';
import { MOCK_AUTOLOGIN, USE_MOCKS } from '@/shared/config';

const KEY = 'angama.jwt';

let current: string | null = null;
let ready = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export const getToken = () => current;
export const isTokenReady = () => ready;

export function subscribeToken(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function loadToken() {
  try {
    current = await SecureStore.getItemAsync(KEY);
    if (!current && USE_MOCKS && MOCK_AUTOLOGIN) current = MOCK_AUTOLOGIN === 'organizer' ? 'mock-u-org' : 'mock-u-demo';
  } finally {
    ready = true;
    emit();
  }
}

export async function saveToken(token: string) {
  current = token;
  emit();
  await SecureStore.setItemAsync(KEY, token);
}

export async function clearToken() {
  current = null;
  emit();
  await SecureStore.deleteItemAsync(KEY);
}
