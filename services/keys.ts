import * as SecureStore from 'expo-secure-store';

// Android Keystore backed. Ids are Firebase ids, which are valid store keys.
export const getSecretKey = (uid: string) => SecureStore.getItemAsync(`secretKey_${uid}`);
export const setSecretKey = (uid: string, key: string) => SecureStore.setItemAsync(`secretKey_${uid}`, key);
export const deleteSecretKey = (uid: string) => SecureStore.deleteItemAsync(`secretKey_${uid}`);

/**
 * The partner's public key is remembered from the first pairing, so a later
 * change on the server is noticed instead of silently trusted.
 */
export async function pinPartnerKey(pairId: string, publicKey: string): Promise<boolean> {
  const name = `partnerKey_${pairId}`;
  const pinned = await SecureStore.getItemAsync(name);
  if (pinned) return pinned === publicKey;
  await SecureStore.setItemAsync(name, publicKey);
  return true;
}
