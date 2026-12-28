import {
  collection, doc, getDoc, getDocFromServer, getDocsFromServer, query, serverTimestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { fingerprint, formatInvite, newInviteCode, parseInvite } from './crypto';
import { pinPartnerKey } from './keys';
import { scheduleDrawReady } from './notify';
import { commitStamped } from './throttle';
import type { Profile } from '../types';

export async function createInvite(me: Profile): Promise<string> {
  const code = newInviteCode();
  const batch = writeBatch(db);
  if (me.activeInvite) batch.delete(doc(db, 'invites', me.activeInvite));
  batch.update(doc(db, 'users', me.uid), { activeInvite: code });
  batch.set(doc(db, 'invites', code), {
    uid: me.uid,
    displayName: me.displayName,
    publicKey: me.publicKey,
    createdAt: serverTimestamp(),
  });
  await commitStamped(batch, me.uid, code);
  return formatInvite(code, me.publicKey);
}

export async function acceptInvite(me: Profile, text: string): Promise<void> {
  const { code, print } = parseInvite(text);
  const snapshot = await getDoc(doc(db, 'invites', code));
  if (!snapshot.exists()) throw new Error('This invite no longer exists');
  const invite = snapshot.data();
  if (invite.uid === me.uid) throw new Error('That is your own invite');
  if (fingerprint(invite.publicKey) !== print) {
    throw new Error('The invite does not match its key. Ask for a new one.');
  }

  const pair = doc(collection(db, 'pairs'));
  // Pin before committing, so the verified key is the one that gets remembered.
  await pinPartnerKey(pair.id, invite.publicKey);
  const batch = writeBatch(db);
  batch.set(pair, {
    members: [invite.uid, me.uid],
    invite: code,
    status: 'active',
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', invite.uid), { pairId: pair.id, activeInvite: null });
  batch.update(doc(db, 'users', me.uid), { pairId: pair.id, activeInvite: null });
  batch.delete(snapshot.ref);
  if (me.activeInvite) batch.delete(doc(db, 'invites', me.activeInvite));
  try {
    await batch.commit();
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      throw new Error('This invite has expired or was already used');
    }
    throw error;
  }
}

/** Deletes the pair and every card in it. Safe to run again if interrupted. */
export async function breakup(pairId: string): Promise<void> {
  const pairRef = doc(db, 'pairs', pairId);
  const { members, status } = (await getDocFromServer(pairRef)).data()!;
  if (status !== 'ending') await updateDoc(pairRef, { status: 'ending' });

  const cards = (await getDocsFromServer(query(collection(db, 'cards'), where('pairId', '==', pairId)))).docs;
  for (let i = 0; i < cards.length; i += 200) {
    const batch = writeBatch(db);
    for (const card of cards.slice(i, i + 200)) {
      batch.delete(doc(card.ref, 'content', 'body'));
      batch.delete(card.ref);
    }
    await batch.commit();
  }

  const batch = writeBatch(db);
  for (const uid of members) batch.update(doc(db, 'users', uid), { pairId: null });
  batch.delete(pairRef);
  await batch.commit();
  await scheduleDrawReady(0).catch(() => {});
}
