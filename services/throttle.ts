import { doc, serverTimestamp, WriteBatch } from 'firebase/firestore';
import { db } from './firebase';

/** The rules only accept rate limited writes that move this record, at most every 20 seconds. */
export const stamp = (batch: WriteBatch, uid: string) =>
  batch.set(doc(db, 'users', uid, 'private', 'throttle'), { lastAt: serverTimestamp() });

export async function commitStamped(batch: WriteBatch, uid: string): Promise<void> {
  stamp(batch, uid);
  try {
    await batch.commit();
  } catch (error: any) {
    if (error.code === 'permission-denied') throw new Error('Please wait a few seconds and try again.');
    throw error;
  }
}
