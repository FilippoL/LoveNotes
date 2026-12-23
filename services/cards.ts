import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection, doc, getDoc, getDocFromServer, getDocsFromServer, onSnapshot, query, serverTimestamp,
  updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { decodeUTF8, encodeUTF8, open, seal } from './crypto';
import { commitStamped } from './throttle';
import { remainingMs } from './timing';
import type { Card, CardType } from '../types';

export const MAX_TEXT = 200;
export const MAX_REPLY = 50;
export const MAX_VOICE_SECONDS = 60;
export const MAX_CARDS = 100;
const MAX_SEALED = 600000; // matches firestore.rules
/** Largest file that still fits once sealed and base64 encoded. */
export const MAX_BYTES = 440000;

export const TEMPLATES = [
  'What I admire about you today is...',
  'I felt loved when...',
  'Something beautiful I see in you...',
  'I am grateful for...',
  'A small thing you did that mattered...',
];

/** The signed-in user's side of a pairing. */
export interface Link {
  uid: string;
  pairId: string;
  partnerId: string;
  key: Uint8Array;
}

const toCard = (id: string, data: any): Card => ({
  ...data,
  id,
  // Still pending on the writer's own phone.
  createdAt: data.createdAt?.toDate() ?? new Date(),
});

const cardsQuery = (pairId: string, creatorId: string, ...extra: [string, unknown][]) =>
  query(
    collection(db, 'cards'),
    where('pairId', '==', pairId),
    where('creatorId', '==', creatorId),
    ...extra.map(([field, value]) => where(field, '==', value)),
  );

const newestFirst = (docs: { id: string; data: () => any }[]) =>
  docs.map((d) => toCard(d.id, d.data())).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

const cardsBy = async (pairId: string, creatorId: string, ...extra: [string, unknown][]) =>
  newestFirst((await getDocsFromServer(cardsQuery(pairId, creatorId, ...extra))).docs);

export const myCards = (link: Link) => cardsBy(link.pairId, link.uid);

/** Live list of one partner's notes. Returns the unsubscribe function. */
export const watchCards = (pairId: string, creatorId: string, onChange: (cards: Card[], fromCache: boolean) => void) =>
  onSnapshot(
    cardsQuery(pairId, creatorId),
    (snapshot) => onChange(newestFirst(snapshot.docs), snapshot.metadata.fromCache),
    () => {}, // access ends with the pairing, which leaves this screen
  );

export async function createCard(link: Link, type: CardType, data: Uint8Array): Promise<void> {
  const sealed = seal(data, link.key);
  if (sealed.length > MAX_SEALED) throw new Error('This note is too large');

  const used = new Set((await myCards(link)).map((c) => c.id));
  const slot = Array.from({ length: MAX_CARDS }, (_, i) => `${link.pairId}_${link.uid}_${i}`).find(
    (id) => !used.has(id),
  );
  if (!slot) throw new Error(`You have ${MAX_CARDS} notes. Delete one of yours to add another.`);

  const card = doc(db, 'cards', slot);
  const batch = writeBatch(db);
  batch.set(card, {
    pairId: link.pairId,
    creatorId: link.uid,
    type,
    isRead: false,
    revealed: false,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(card, 'content', 'body'), { pairId: link.pairId, creatorId: link.uid, data: sealed });
  await commitStamped(batch, link.uid, slot);
}

export async function deleteCard(cardId: string): Promise<void> {
  const card = doc(db, 'cards', cardId);
  const batch = writeBatch(db);
  batch.delete(doc(card, 'content', 'body'));
  batch.delete(card);
  await batch.commit();
}

export async function getCard(cardId: string): Promise<{ card: Card; sealed: string }> {
  const ref = doc(db, 'cards', cardId);
  const [card, body] = await Promise.all([getDoc(ref), getDoc(doc(ref, 'content', 'body'))]);
  if (!card.exists() || !body.exists()) throw new Error('This note no longer exists');
  return { card: toCard(card.id, card.data()), sealed: body.data().data };
}

export const decrypt = (sealed: string, link: Link) => open(sealed, link.key);

/** An empty reply is a heart. One per note, set by its reader. */
export const react = (cardId: string, reply: string, link: Link) =>
  updateDoc(doc(db, 'cards', cardId), { reaction: seal(decodeUTF8(reply.trim().slice(0, MAX_REPLY)), link.key) });

export const readReaction = (card: Card, link: Link) =>
  card.reaction === undefined ? null : encodeUTF8(decrypt(card.reaction, link));

// How far this phone's clock is from the server's, learnt at the last draw.
const OFFSET = 'clockOffset';

export async function cooldownRemaining(uid: string): Promise<number> {
  const [snapshot, offset] = await Promise.all([
    getDoc(doc(db, 'users', uid, 'private', 'draw')),
    AsyncStorage.getItem(OFFSET),
  ]);
  const last = snapshot.data()?.lastDrawAt?.toMillis();
  return last ? remainingMs(last, Date.now() + Number(offset ?? 0)) : 0;
}

/** Draws one of the partner's unread cards. Returns null if they have written none. */
export async function drawCard(link: Link): Promise<string | null> {
  let deck = await cardsBy(link.pairId, link.partnerId, ['isRead', false]);
  if (deck.length === 0) {
    deck = await cardsBy(link.pairId, link.partnerId);
    if (deck.length === 0) return null;
    // Every card has been read: start the cycle again.
    const reset = writeBatch(db);
    for (const card of deck) reset.update(doc(db, 'cards', card.id), { isRead: false });
    await reset.commit();
  }

  const card = deck[Math.floor(Math.random() * deck.length)];
  const record = doc(db, 'users', link.uid, 'private', 'draw');
  const batch = writeBatch(db);
  batch.set(record, { lastDrawAt: serverTimestamp(), cardId: card.id });
  batch.update(doc(db, 'cards', card.id), { isRead: true, revealed: true });
  try {
    await batch.commit();
  } catch (error: any) {
    if (error.code === 'permission-denied') throw new Error('Please wait before drawing again');
    throw error;
  }
  // Best effort: the note is drawn, a lost connection here must not look like a failure.
  try {
    const stamped = (await getDocFromServer(record)).data()?.lastDrawAt?.toMillis();
    if (stamped) await AsyncStorage.setItem(OFFSET, String(stamped - Date.now()));
  } catch {
    // the countdown falls back to the last known offset
  }
  return card.id;
}
