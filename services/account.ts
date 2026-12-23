import {
  createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, reauthenticateWithCredential,
  sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import * as crypto from './crypto';
import * as keys from './keys';
import { breakup } from './partner';
import { commitStamped, waitTurn } from './throttle';
import { stopAlerts } from './notify';
import type { Profile } from '../types';

export const signIn = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const resendVerification = () => sendEmailVerification(auth.currentUser!);
export const logOut = () => signOut(auth);

export async function register(email: string, password: string, displayName: string) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(user, { displayName });
  await sendEmailVerification(user);
}

const backupRef = (uid: string) => doc(db, 'users', uid, 'private', 'keyBackup');

/** First sign-in, or resuming a sign-up that stopped before the profile was written. */
export async function setUpAccount(passphrase: string, displayName: string): Promise<void> {
  const { uid, email } = auth.currentUser!;
  const pair = crypto.generateKeyPair();
  const backup = await crypto.wrapKey(pair.secretKey, passphrase);
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid), {
    email,
    displayName: displayName.trim().slice(0, 50),
    publicKey: pair.publicKey,
    pairId: null,
    activeInvite: null,
    createdAt: serverTimestamp(),
  });
  batch.set(backupRef(uid), backup);
  await commitStamped(batch, uid);
  await keys.setSecretKey(uid, pair.secretKey);
}

export async function restoreKey(me: Profile, passphrase: string): Promise<void> {
  const snapshot = await getDoc(backupRef(me.uid));
  if (!snapshot.exists()) throw new Error('No key backup found. Use "Start over".');
  const secret = await crypto.unwrapKey(snapshot.data() as crypto.KeyBackup, passphrase);
  if (!secret || crypto.publicKeyOf(secret) !== me.publicKey) throw new Error('Wrong passphrase');
  await keys.setSecretKey(me.uid, secret);
}

/** Lost phone and passphrase: end the pairing (old cards are unreadable) and make a new key. */
export async function startOver(me: Profile, passphrase: string): Promise<void> {
  if (passphrase.length < crypto.MIN_PASSPHRASE) {
    throw new Error(`Passphrase must be at least ${crypto.MIN_PASSPHRASE} characters`);
  }
  if (me.pairId) await breakup(me.pairId);
  const pair = crypto.generateKeyPair();
  const backup = await crypto.wrapKey(pair.secretKey, passphrase);
  const batch = writeBatch(db);
  // A paired account has no invite: pairing removed it.
  if (me.activeInvite) batch.delete(doc(db, 'invites', me.activeInvite));
  batch.update(doc(db, 'users', me.uid), { publicKey: pair.publicKey, activeInvite: null });
  batch.set(backupRef(me.uid), backup);
  await commitStamped(batch, me.uid);
  await keys.setSecretKey(me.uid, pair.secretKey);
}

const reauthenticate = (password: string) =>
  reauthenticateWithCredential(auth.currentUser!, EmailAuthProvider.credential(auth.currentUser!.email!, password));

export async function changePassphrase(uid: string, passphrase: string, password: string): Promise<void> {
  // An unlocked phone alone must not be enough to replace the backup.
  await reauthenticate(password);
  const secret = await keys.getSecretKey(uid);
  if (!secret) throw new Error('This phone does not have your key');
  const batch = writeBatch(db);
  batch.set(backupRef(uid), await crypto.wrapKey(secret, passphrase));
  await commitStamped(batch, uid);
}

export async function deleteAccount(me: Profile, password: string): Promise<void> {
  const user = auth.currentUser!;
  // Ask first: Firebase refuses to delete a stale session after the data is already gone.
  await reauthenticate(password);
  if (me.pairId) await breakup(me.pairId);
  // The throttle record can only be deleted once it is 20 seconds old.
  await waitTurn(me.uid);
  const batch = writeBatch(db);
  if (me.activeInvite) batch.delete(doc(db, 'invites', me.activeInvite));
  batch.delete(doc(db, 'users', me.uid, 'private', 'draw'));
  batch.delete(backupRef(me.uid));
  batch.delete(doc(db, 'users', me.uid, 'private', 'throttle'));
  batch.delete(doc(db, 'users', me.uid));
  await batch.commit();
  await keys.deleteSecretKey(me.uid);
  await stopAlerts().catch(() => {});
  await deleteUser(user);
}
