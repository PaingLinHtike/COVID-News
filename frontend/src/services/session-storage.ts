import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const key = 'covid.auth.token.v1';
// Never place bearer tokens or passwords in AsyncStorage/localStorage.
// Web sessions are memory-only until a cookie-based web auth flow is deployed.
export const canRememberSession = Platform.OS !== 'web';
let pending: Promise<unknown> = Promise.resolve();
function ordered<T>(operation: () => Promise<T>): Promise<T> {
  const next = pending.then(operation, operation);
  pending = next.catch(() => undefined);
  return next;
}
export const sessionStorage = {
  read: () => ordered(() => canRememberSession ? SecureStore.getItemAsync(key) : Promise.resolve(null)),
  save: (token: string) => ordered(() => canRememberSession ? SecureStore.setItemAsync(key, token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }) : Promise.resolve()),
  clear: () => ordered(() => canRememberSession ? SecureStore.deleteItemAsync(key) : Promise.resolve()),
};
