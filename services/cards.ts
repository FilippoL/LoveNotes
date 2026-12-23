import {
  collection, doc, getDoc, getDocsFromServer, query, serverTimestamp, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { open, seal } from './crypto';
import type { Card, CardType } from '../types';

export const MAX_TEXT = 200;
export const MAX_VOICE_SECONDS = 60;
export const MAX_CARDS = 100;
export const COOLDOWN_MS = 15 * 60 * 1000;
const MAX_SEALED = 600000; // matches firestore.rules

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
  createdAt: data.createdAt?.toDate() ?? new Date(),
});

async function cardsBy(pairId: string, creatorId: string, ...extra: [string, unknown][]) {
  const snapshot = await getDocsFromServer(
    query(
      collection(db, 'cards'),
      where('pairId', '==', pairId),
      where('creatorId', '==', creatorId),
      ...extra.map(([field, value]) => where(field, '==', value)),
    ),
  );
  return snapshot.docs
    .map((d) => toCard(d.id, d.data()))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export const myCards = (link: Link) => cardsBy(link.pairId, link.uid);
export const partnerCards = (link: Link) => cardsBy(link.pairId, link.partnerId);

export async function createCard(link: Link, type: CardType, data: Uint8Array): Promise<void> {
  const sealed = seal(data, link.key);
  if (sealed.length > MAX_SEALED) throw new Error('This recording is too large');

  const used = new Set((await myCards(link)).map((c) => c.id));
  const slot = Array.from({ length: MAX_CARDS }, (_, i) => `${link.pairId}_${link.uid}_${i}`).find(
    (id) => !used.has(id),
  );
  if (!slot) throw new Error(`You have ${MAX_CARDS} cards. Delete one of yours to add another.`);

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
  await batch.commit();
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
  if (!card.exists() || !body.exists()) throw new Error('Card not found');
  return { card: toCard(card.id, card.data()), sealed: body.data().data };
}

export const decrypt = (sealed: string, link: Link) => open(sealed, link.key);

export async function cooldownRemaining(uid: string): Promise<number> {
  const snapshot = await getDoc(doc(db, 'users', uid, 'private', 'draw'));
  const last = snapshot.data()?.lastDrawAt?.toDate();
  return last ? Math.max(0, last.getTime() + COOLDOWN_MS - Date.now()) : 0;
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
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', link.uid, 'private', 'draw'), {
    lastDrawAt: serverTimestamp(),
    cardId: card.id,
  });
  batch.update(doc(db, 'cards', card.id), { isRead: true, revealed: true });
  try {
    await batch.commit();
  } catch (error: any) {
    if (error.code === 'permission-denied') throw new Error('Please wait before drawing again');
    throw error;
  }
  return card.id;
}
