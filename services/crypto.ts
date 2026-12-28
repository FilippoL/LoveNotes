import nacl from 'tweetnacl';
import { decodeBase64, encodeBase64, decodeUTF8, encodeUTF8 } from 'tweetnacl-util';
// Native: in plain JavaScript on Hermes this takes about half a minute.
import { scrypt } from 'react-native-quick-crypto';

export { decodeBase64, encodeBase64, decodeUTF8, encodeUTF8 };

export const MIN_PASSPHRASE = 12;
// OWASP floor. Stored with each backup so it can be raised later.
const SCRYPT = { n: 2 ** 15, r: 8, p: 3 };

export interface KeyBackup {
  salt: string;
  nonce: string;
  box: string;
  n: number;
  r: number;
  p: number;
}

export function generateKeyPair() {
  const pair = nacl.box.keyPair();
  return { publicKey: encodeBase64(pair.publicKey), secretKey: encodeBase64(pair.secretKey) };
}

export function publicKeyOf(secretKey: string): string {
  return encodeBase64(nacl.box.keyPair.fromSecretKey(decodeBase64(secretKey)).publicKey);
}

export function sharedKey(theirPublicKey: string, mySecretKey: string): Uint8Array {
  return nacl.box.before(decodeBase64(theirPublicKey), decodeBase64(mySecretKey));
}

export function seal(data: Uint8Array, key: Uint8Array): string {
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const box = nacl.secretbox(data, nonce, key);
  const out = new Uint8Array(nonce.length + box.length);
  out.set(nonce);
  out.set(box, nonce.length);
  return encodeBase64(out);
}

export function open(sealed: string, key: Uint8Array): Uint8Array {
  const bytes = decodeBase64(sealed);
  const n = nacl.secretbox.nonceLength;
  const data = nacl.secretbox.open(bytes.slice(n), bytes.slice(0, n), key);
  if (!data) throw new Error('Could not decrypt: wrong key or damaged data');
  return data;
}

function derive(passphrase: string, salt: Uint8Array, p: typeof SCRYPT): Promise<Uint8Array> {
  // scrypt needs about 128 * r * N bytes, which is over the default limit at our settings.
  const options = { N: p.n, r: p.r, p: p.p, maxmem: 64 * 1024 * 1024 };
  return new Promise((resolve, reject) =>
    scrypt(decodeUTF8(passphrase.normalize('NFKC')), salt, nacl.secretbox.keyLength, options, (error, key) =>
      error || !key ? reject(error) : resolve(new Uint8Array(key)),
    ),
  );
}

export async function wrapKey(secretKey: string, passphrase: string): Promise<KeyBackup> {
  if (passphrase.length < MIN_PASSPHRASE) {
    throw new Error(`Passphrase must be at least ${MIN_PASSPHRASE} characters`);
  }
  const salt = nacl.randomBytes(16);
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const key = await derive(passphrase, salt, SCRYPT);
  return {
    salt: encodeBase64(salt),
    nonce: encodeBase64(nonce),
    box: encodeBase64(nacl.secretbox(decodeBase64(secretKey), nonce, key)),
    ...SCRYPT,
  };
}

/** Returns null when the passphrase is wrong. */
export async function unwrapKey(backup: KeyBackup, passphrase: string): Promise<string | null> {
  const key = await derive(passphrase, decodeBase64(backup.salt), backup);
  const secret = nacl.secretbox.open(decodeBase64(backup.box), decodeBase64(backup.nonce), key);
  return secret ? encodeBase64(secret) : null;
}

const urlSafe = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** 128-bit fingerprint of a public key. */
export function fingerprint(publicKey: string): string {
  return urlSafe(encodeBase64(nacl.hash(decodeBase64(publicKey)).slice(0, 16)));
}

/**
 * Same on both phones only if each holds the other's real key.
 * Pass your own key as derived on this phone, never as read from the server.
 */
export function safetyCode(a: string, b: string): string {
  const hash = nacl.hash(decodeUTF8([a, b].sort().join('|'))).slice(0, 16);
  const hex = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.toUpperCase().match(/.{4}/g)!.join(' ');
}

export function newInviteCode(): string {
  return urlSafe(encodeBase64(nacl.randomBytes(16)));
}

export const formatInvite = (code: string, publicKey: string) => `${code}.${fingerprint(publicKey)}`;

export function parseInvite(text: string): { code: string; print: string } {
  const match = text.trim().match(/(?:^|\s)([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})$/);
  if (!match) throw new Error('That is not a valid invite code');
  return { code: match[1], print: match[2] };
}
