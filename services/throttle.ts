import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, serverTimestamp, WriteBatch } from 'firebase/firestore';
import { db } from './firebase';

const WAIT_MS = 20000; // matches firestore.rules
const lastKey = (uid: string) => `lastWrite_${uid}`;

/** Waits out what is left since this phone's last limited write, so nobody sees a refusal. */
export async function waitTurn(uid: string): Promise<void> {
  const left = Number(await AsyncStorage.getItem(lastKey(uid))) + WAIT_MS - Date.now();
  if (left > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(left, WAIT_MS)));
}

/**
 * The rules only accept these writes if they move this record, at most every
 * 20 seconds. `target` names what the move pays for.
 */
export async function commitStamped(batch: WriteBatch, uid: string, target = 'key'): Promise<void> {
  await waitTurn(uid);
  batch.set(doc(db, 'users', uid, 'private', 'throttle'), { lastAt: serverTimestamp(), target });
  await batch.commit();
  await AsyncStorage.setItem(lastKey(uid), String(Date.now()));
}
