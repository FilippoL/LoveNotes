import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { publicKeyOf, safetyCode, sharedKey } from '../services/crypto';
import * as keys from '../services/keys';
import type { Link } from '../services/cards';
import type { Profile } from '../types';

export type Phase =
  | 'loading'
  | 'signedOut'
  | 'needsVerification' // nothing is written before the email is confirmed
  | 'needsSetup' // signed in, no profile yet
  | 'needsKey' // profile exists, this phone has no key
  | 'unpaired'
  | 'paired'
  | 'ending'; // a breakup was interrupted

interface Session {
  phase: Phase;
  user: User | null;
  profile: Profile | null;
  partner: Profile | null;
  link: Link | null;
  emailVerified: boolean;
  keyMismatch: boolean;
  safety: string | null; // compared by the partners out of band
  refreshKey: () => Promise<void>;
  refreshVerification: () => Promise<void>;
}

const Context = createContext<Session | null>(null);
export const useSession = () => useContext(Context)!;

/** Live document. Waits for the server so a rejected write never looks saved. */
function useDoc(path: string | null) {
  const [state, setState] = useState<{ path: string; data: any } | null>(null);
  useEffect(() => {
    if (!path) return;
    const unsubscribe = onSnapshot(
      doc(db, path),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.hasPendingWrites) return;
        if (!snapshot.exists() && snapshot.metadata.fromCache) return;
        setState({ path, data: snapshot.data() ?? null });
      },
      // Access ends when a pairing does.
      () => setState({ path, data: null }),
    );
    // Never reuse an old answer when the same path is opened again.
    return () => {
      unsubscribe();
      setState(null);
    };
  }, [path]);
  // undefined while loading, null when the document does not exist.
  return state && state.path === path ? state.data : undefined;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [emailVerified, setEmailVerified] = useState(false);
  const [secret, setSecret] = useState<{ uid: string; key: string | null } | null>(null);
  const [pinOk, setPinOk] = useState<{ pairId: string; ok: boolean } | null>(null);

  useEffect(
    () =>
      onAuthStateChanged(auth, async (next) => {
        // The rules read email_verified from the token, which can be stale after a restart.
        if (next?.emailVerified) await next.getIdToken(true).catch(() => {});
        setUser(next);
        setEmailVerified(!!next?.emailVerified);
      }),
    [],
  );

  const uid = user?.uid;
  const data = useDoc(uid ? `users/${uid}` : null);
  const profile: Profile | null = uid && data ? { uid, ...data } : null;
  const pairId = profile?.pairId ?? null;
  const pair = useDoc(pairId ? `pairs/${pairId}` : null);
  const partnerId: string | undefined = pair?.members.find((m: string) => m !== uid);
  const partnerData = useDoc(partnerId ? `users/${partnerId}` : null);
  const partner: Profile | null = partnerId && partnerData ? { uid: partnerId, ...partnerData } : null;

  const refreshKey = useCallback(async () => {
    const current = auth.currentUser?.uid;
    if (current) setSecret({ uid: current, key: await keys.getSecretKey(current) });
  }, []);
  // Also re-read when the public key changes ("Start over").
  useEffect(() => {
    refreshKey();
  }, [uid, profile?.publicKey, refreshKey]);

  const partnerKey = partner?.publicKey;
  useEffect(() => {
    if (pairId && partnerKey) {
      keys.pinPartnerKey(pairId, partnerKey).then((ok) => setPinOk({ pairId, ok }));
    }
  }, [pairId, partnerKey]);

  const refreshVerification = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    await current.reload();
    await current.getIdToken(true); // the rules read email_verified from the token
    setEmailVerified(current.emailVerified);
  }, []);

  const myKey = secret && secret.uid === uid ? secret.key : undefined;
  const trusted = pinOk?.pairId === pairId && pinOk?.ok;
  const link = useMemo<Link | null>(
    () =>
      uid && pairId && partnerId && partnerKey && myKey && trusted
        ? { uid, pairId, partnerId, key: sharedKey(partnerKey, myKey) }
        : null,
    [uid, pairId, partnerId, partnerKey, myKey, trusted],
  );
  const safety = useMemo(
    () => (link && myKey && partnerKey ? safetyCode(publicKeyOf(myKey), partnerKey) : null),
    [link, myKey, partnerKey],
  );
  const keyMismatch = pinOk?.pairId === pairId && pinOk?.ok === false;

  let phase: Phase;
  if (user === undefined) phase = 'loading';
  else if (!user) phase = 'signedOut';
  else if (data === undefined || myKey === undefined) phase = 'loading';
  else if (!emailVerified && !pairId) phase = 'needsVerification';
  else if (!profile) phase = 'needsSetup';
  else if (!myKey) phase = 'needsKey';
  else if (!pairId) phase = 'unpaired';
  else if (pair?.status === 'ending') phase = 'ending';
  else if (link || keyMismatch) phase = 'paired';
  else phase = 'loading';

  return (
    <Context.Provider
      value={{
        phase,
        user: user ?? null,
        profile,
        partner,
        link,
        emailVerified,
        keyMismatch,
        safety,
        refreshKey,
        refreshVerification,
      }}
    >
      {children}
    </Context.Provider>
  );
}
