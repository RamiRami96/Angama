import * as SecureStore from 'expo-secure-store';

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
