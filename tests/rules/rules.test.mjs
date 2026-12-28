import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, collection, query, where,
  serverTimestamp, Timestamp,
} from 'firebase/firestore';

const PID = 'P'.repeat(20);
const CODE = 'c'.repeat(22);
let env;
const db = (uid, verified = true) =>
  env.authenticatedContext(uid, { email: `${uid}@x.it`, email_verified: verified }).firestore();
const profile = (uid) => ({
  email: `${uid}@x.it`, displayName: uid, publicKey: `key-${uid}`,
  pairId: null, activeInvite: null, createdAt: serverTimestamp(),
});
const seed = (fn) => env.withSecurityRulesDisabled((ctx) => fn(ctx.firestore()));
const stamp = (b, d, uid, target = 'key') =>
  b.set(doc(d, 'users', uid, 'private', 'throttle'), { lastAt: serverTimestamp(), target });
// Pretend the last write was long ago, so a test is not slowed by the rate limit.
const rest = (uid) => seed((s) => deleteDoc(doc(s, 'users', uid, 'private', 'throttle')));

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lovenotes',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (s) => {
    for (const u of ['ann', 'bob', 'eve']) await setDoc(doc(s, 'users', u), profile(u));
  });
});

async function invite(uid = 'ann', code = CODE, d = db(uid)) {
  await rest(uid);
  const b = writeBatch(d);
  stamp(b, d, uid, code);
  b.update(doc(d, 'users', uid), { activeInvite: code });
  b.set(doc(d, 'invites', code), { uid, displayName: uid, publicKey: `key-${uid}`, createdAt: serverTimestamp() });
  return b.commit();
}
function accept(me = 'bob', inviter = 'ann', pid = PID, code = CODE) {
  const d = db(me);
  const b = writeBatch(d);
  b.set(doc(d, 'pairs', pid), { members: [inviter, me], invite: code, status: 'active', createdAt: serverTimestamp() });
  b.update(doc(d, 'users', inviter), { pairId: pid, activeInvite: null });
  b.update(doc(d, 'users', me), { pairId: pid, activeInvite: null });
  b.delete(doc(d, 'invites', code));
  return b.commit();
}
async function paired() {
  await invite();
  await accept();
}
const cardId = (uid, slot = 0) => `${PID}_${uid}_${slot}`;
async function addCard(uid, slot = 0, data = 'cipher', type = 'text') {
  await rest(uid);
  const d = db(uid);
  const id = cardId(uid, slot);
  const b = writeBatch(d);
  stamp(b, d, uid, id);
  b.set(doc(d, 'cards', id), { pairId: PID, creatorId: uid, type, isRead: false, revealed: false, createdAt: serverTimestamp() });
  b.set(doc(d, 'cards', id, 'content', 'body'), { pairId: PID, creatorId: uid, data });
  return b.commit();
}
function draw(uid, ...ids) {
  const d = db(uid);
  const b = writeBatch(d);
  b.set(doc(d, 'users', uid, 'private', 'draw'), { lastDrawAt: serverTimestamp(), cardId: ids[0] });
  for (const id of ids) b.update(doc(d, 'cards', id), { isRead: true, revealed: true });
  return b.commit();
}
const body = (uid, id) => getDoc(doc(db(uid), 'cards', id, 'content', 'body'));

test('sign-up writes own profile and backup only', async () => {
  const d = db('new');
  const b = writeBatch(d);
  stamp(b, d, 'new');
  b.set(doc(d, 'users', 'new'), profile('new'));
  b.set(doc(d, 'users', 'new', 'private', 'keyBackup'), { salt: 's', nonce: 'n', box: 'b', n: 32768, r: 8, p: 3 });
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(db('new'), 'users', 'other'), profile('other')));
  await assertFails(getDoc(doc(db('eve'), 'users', 'new', 'private', 'keyBackup')));
});

test('unpaired and foreign users are unreadable and unwritable', async () => {
  await assertFails(getDoc(doc(db('eve'), 'users', 'ann')));
  await assertFails(getDocs(collection(db('eve'), 'users')));
  await assertFails(updateDoc(doc(db('eve'), 'users', 'ann'), { pairId: PID }));
  await paired();
  await assertFails(getDoc(doc(db('eve'), 'users', 'ann')));
  await assertFails(getDoc(doc(db('eve'), 'pairs', PID)));
  await assertSucceeds(getDoc(doc(db('bob'), 'users', 'ann')));
});

test('invites: verified only, never listed, stale ones rejected', async () => {
  await assertFails(invite('ann', CODE, db('ann', false)));
  await assertSucceeds(invite());
  await assertSucceeds(getDoc(doc(db('bob'), 'invites', CODE)));
  await assertFails(getDocs(collection(db('bob'), 'invites')));
  await seed((s) => updateDoc(doc(s, 'users', 'ann'), { activeInvite: 'd'.repeat(22) }));
  await assertFails(accept());
});

test('invites expire after seven days', async () => {
  await invite();
  await seed((s) => updateDoc(doc(s, 'invites', CODE), { createdAt: Timestamp.fromMillis(Date.now() - 8 * 864e5) }));
  await assertFails(accept());
});

test('pairing is atomic and single use', async () => {
  await invite();
  await assertFails(setDoc(doc(db('bob'), 'pairs', PID), { members: ['ann', 'bob'], invite: CODE, status: 'active', createdAt: serverTimestamp() }));
  await assertSucceeds(accept());
  await assertFails(accept('eve', 'ann', 'Q'.repeat(20)));
});

test('cards: only members, capped slots, bounded size', async () => {
  await paired();
  await assertSucceeds(addCard('ann'));
  await assertFails(addCard('ann', 100));
  await assertFails(addCard('ann', 1, 'x'.repeat(600001)));
  await assertFails(addCard('eve'));
  await assertFails(getDocs(query(collection(db('eve'), 'cards'), where('pairId', '==', PID))));
  await assertSucceeds(getDocs(query(collection(db('bob'), 'cards'), where('pairId', '==', PID), where('creatorId', '==', 'ann'), where('isRead', '==', false))));
});

test('draw: content hidden until drawn, cooldown enforced', async () => {
  await paired();
  await addCard('ann', 0);
  await addCard('ann', 1);
  await addCard('bob', 0);
  await assertSucceeds(body('ann', cardId('ann')));
  await assertFails(body('bob', cardId('ann')));
  await assertFails(updateDoc(doc(db('bob'), 'cards', cardId('ann')), { isRead: true, revealed: true }));
  await assertFails(draw('bob', cardId('bob')));
  await assertFails(draw('bob', cardId('ann', 0), cardId('ann', 1)));
  await assertSucceeds(draw('bob', cardId('ann', 0)));
  await assertSucceeds(body('bob', cardId('ann', 0)));
  await assertFails(draw('bob', cardId('ann', 1)));
  await assertFails(deleteDoc(doc(db('bob'), 'users', 'bob', 'private', 'draw')));
  await seed((s) => updateDoc(doc(s, 'users', 'bob', 'private', 'draw'), { lastDrawAt: Timestamp.fromMillis(Date.now() - 16 * 60e3) }));
  await assertSucceeds(draw('bob', cardId('ann', 1)));
  await assertSucceeds(updateDoc(doc(db('bob'), 'cards', cardId('ann', 0)), { isRead: false }));
  await assertFails(updateDoc(doc(db('bob'), 'cards', cardId('ann', 0)), { revealed: false }));
});

function deleteCards(uid, ids) {
  const d = db(uid);
  const b = writeBatch(d);
  for (const id of ids) {
    b.delete(doc(d, 'cards', id, 'content', 'body'));
    b.delete(doc(d, 'cards', id));
  }
  return b.commit();
}
function finishBreakup(uid) {
  const d = db(uid);
  const b = writeBatch(d);
  b.update(doc(d, 'users', 'ann'), { pairId: null });
  b.update(doc(d, 'users', 'bob'), { pairId: null });
  b.delete(doc(d, 'pairs', PID));
  return b.commit();
}

test('breakup: mark, delete 200 cards, unpair; creators free their own slots', async () => {
  await paired();
  await addCard('ann', 0);
  await assertFails(deleteCards('bob', [cardId('ann')]));
  await assertSucceeds(deleteCards('ann', [cardId('ann')]));
  const ids = [];
  await seed(async (s) => {
    for (let i = 0; i < 100; i++) {
      for (const u of ['ann', 'bob']) {
        ids.push(cardId(u, i));
        await setDoc(doc(s, 'cards', cardId(u, i)), { pairId: PID, creatorId: u, isRead: false, revealed: false });
        await setDoc(doc(s, 'cards', cardId(u, i), 'content', 'body'), { pairId: PID, creatorId: u, data: 'x' });
      }
    }
  });
  await assertFails(finishBreakup('bob'));
  await assertSucceeds(updateDoc(doc(db('bob'), 'pairs', PID), { status: 'ending' }));
  await assertFails(addCard('ann', 0));
  await assertSucceeds(deleteCards('bob', ids));
  await assertSucceeds(finishBreakup('bob'));
});

test('account deletion only when unpaired, taking the draw record with it', async () => {
  await paired();
  await assertFails(deleteDoc(doc(db('bob'), 'users', 'bob')));
  await assertFails(updateDoc(doc(db('bob'), 'users', 'bob'), { publicKey: 'new' }));
  await seed((s) => updateDoc(doc(s, 'users', 'bob'), { pairId: null }));
  await seed((s) => setDoc(doc(s, 'users', 'bob', 'private', 'draw'), { lastDrawAt: Timestamp.now(), cardId: 'x' }));
  const d = db('bob');
  const b = writeBatch(d);
  b.delete(doc(d, 'users', 'bob', 'private', 'draw'));
  b.delete(doc(d, 'users', 'bob', 'private', 'keyBackup'));
  b.delete(doc(d, 'users', 'bob'));
  await assertSucceeds(b.commit());
});

test('a creator cannot block the breakup by deleting only a card body', async () => {
  await paired();
  await addCard('ann');
  await assertSucceeds(deleteDoc(doc(db('ann'), 'cards', cardId('ann'), 'content', 'body')));
  await assertSucceeds(updateDoc(doc(db('bob'), 'pairs', PID), { status: 'ending' }));
  await assertSucceeds(deleteCards('bob', [cardId('ann')]));
});

test('cards left behind cannot be drawn by a pair without their creator', async () => {
  await paired();
  await addCard('ann');
  // bob unpairs without deleting anything, then reuses the pair id with a second account
  await assertSucceeds(updateDoc(doc(db('bob'), 'pairs', PID), { status: 'ending' }));
  await assertSucceeds(finishBreakup('bob'));
  await assertSucceeds(invite('eve'));
  await assertSucceeds(accept('bob', 'eve'));
  await assertFails(draw('bob', cardId('ann')));
  await assertFails(body('bob', cardId('ann')));
});

test('nothing is written before the email is confirmed', async () => {
  const d = db('new', false);
  const b = writeBatch(d);
  stamp(b, d, 'new');
  b.set(doc(d, 'users', 'new'), profile('new'));
  await assertFails(b.commit());
  await assertFails(setDoc(doc(d, 'users', 'new', 'private', 'throttle'), { lastAt: serverTimestamp(), target: 'key' }));
});

test('new notes and invites are rate limited', async () => {
  await paired();
  await addCard('ann', 0);
  const d = db('ann');
  const again = (withStamp) => {
    const b = writeBatch(d);
    if (withStamp) stamp(b, d, 'ann', cardId('ann', 1));
    b.set(doc(d, 'cards', cardId('ann', 1)), { pairId: PID, creatorId: 'ann', type: 'text', isRead: false, revealed: false, createdAt: serverTimestamp() });
    b.set(doc(d, 'cards', cardId('ann', 1), 'content', 'body'), { pairId: PID, creatorId: 'ann', data: 'x' });
    return b.commit();
  };
  await assertFails(again(true));
  await assertFails(again(false));
  await assertFails(deleteDoc(doc(d, 'users', 'ann', 'private', 'throttle')));
  await seed((s) => updateDoc(doc(s, 'users', 'ann', 'private', 'throttle'), { lastAt: Timestamp.fromMillis(Date.now() - 30e3) }));
  await assertSucceeds(again(true));
});

test('old invites cannot be left behind, and no-op writes are refused', async () => {
  await invite();
  await assertFails(invite('ann', 'e'.repeat(22)));
  await assertFails(updateDoc(doc(db('bob'), 'users', 'bob'), { activeInvite: null }));
  await assertFails(updateDoc(doc(db('bob'), 'users', 'bob'), { displayName: 'x' }));
});

test('photo notes are allowed, other types are not', async () => {
  await paired();
  await assertSucceeds(addCard('ann', 0, 'cipher', 'photo'));
  await assertFails(addCard('ann', 1, 'cipher', 'video'));
});

test('only the reader reacts, once, to a revealed note', async () => {
  await paired();
  await addCard('ann', 0);
  const react = (uid, reaction) => updateDoc(doc(db(uid), 'cards', cardId('ann')), { reaction });
  await assertFails(react('bob', 'sealed'));
  await assertSucceeds(draw('bob', cardId('ann')));
  await assertFails(react('ann', 'sealed'));
  await assertFails(react('bob', 'x'.repeat(401)));
  await assertSucceeds(react('bob', 'sealed'));
  await assertFails(react('bob', 'other'));
});

test('one stamp buys one note', async () => {
  await paired();
  await rest('ann');
  const d = db('ann');
  const b = writeBatch(d);
  stamp(b, d, 'ann', cardId('ann', 0));
  for (const slot of [0, 1]) {
    b.set(doc(d, 'cards', cardId('ann', slot)), { pairId: PID, creatorId: 'ann', type: 'text', isRead: false, revealed: false, createdAt: serverTimestamp() });
    b.set(doc(d, 'cards', cardId('ann', slot), 'content', 'body'), { pairId: PID, creatorId: 'ann', data: 'x' });
  }
  await assertFails(b.commit());
});

test('a body cannot be written again after the note exists', async () => {
  await paired();
  await addCard('ann');
  const ref = doc(db('ann'), 'cards', cardId('ann'), 'content', 'body');
  await assertSucceeds(deleteDoc(ref));
  await assertFails(setDoc(ref, { pairId: PID, creatorId: 'ann', data: 'swapped' }));
});

test('records cannot be created and deleted in a loop', async () => {
  const draws = (verified) => setDoc(doc(db('new', verified), 'users', 'new', 'private', 'draw'), { lastDrawAt: serverTimestamp(), cardId: 'x' });
  await assertFails(draws(false));
  await assertFails(draws(true));
  const own = doc(db('new'), 'users', 'new', 'private', 'throttle');
  await assertSucceeds(setDoc(own, { lastAt: serverTimestamp(), target: 'key' }));
  await assertFails(deleteDoc(own));
  await seed((s) => updateDoc(doc(s, 'users', 'new', 'private', 'throttle'), { lastAt: Timestamp.fromMillis(Date.now() - 30e3) }));
  await assertSucceeds(deleteDoc(own));
  await assertFails(deleteDoc(doc(db('new', false), 'cards', 'x', 'content', 'body')));
});

test('clearing the active invite deletes the invite too', async () => {
  await invite();
  await assertFails(updateDoc(doc(db('ann'), 'users', 'ann'), { activeInvite: null }));
  const d = db('ann');
  const b = writeBatch(d);
  b.delete(doc(d, 'invites', CODE));
  b.update(doc(d, 'users', 'ann'), { activeInvite: null });
  await assertSucceeds(b.commit());
});
