import * as c from '../services/crypto';

// Same algorithm; the native module only exists on a device.
jest.mock('react-native-quick-crypto', () => require('crypto'));

test('partners derive the same key and only they can read', () => {
  const ann = c.generateKeyPair();
  const bob = c.generateKeyPair();
  const eve = c.generateKeyPair();
  const sealed = c.seal(c.decodeUTF8('ciao ❤'), c.sharedKey(bob.publicKey, ann.secretKey));
  expect(c.encodeUTF8(c.open(sealed, c.sharedKey(ann.publicKey, bob.secretKey)))).toBe('ciao ❤');
  expect(() => c.open(sealed, c.sharedKey(ann.publicKey, eve.secretKey))).toThrow();
});

test('passphrase backup restores the key and rejects a wrong passphrase', async () => {
  const { secretKey, publicKey } = c.generateKeyPair();
  const backup = await c.wrapKey(secretKey, 'correct horse battery');
  expect(await c.unwrapKey(backup, 'correct horse battery')).toBe(secretKey);
  expect(await c.unwrapKey(backup, 'wrong horse battery')).toBeNull();
  expect(c.publicKeyOf(secretKey)).toBe(publicKey);
  await expect(c.wrapKey(secretKey, 'short')).rejects.toThrow();
}, 30000);

test('invite codes round trip and fit the rules', () => {
  const { publicKey } = c.generateKeyPair();
  for (let i = 0; i < 50; i++) {
    const code = c.newInviteCode();
    expect(c.parseInvite(` ${c.formatInvite(code, publicKey)} `)).toEqual({
      code,
      print: c.fingerprint(publicKey),
    });
  }
  const code = c.newInviteCode();
  const shared = `Join me on LoveNotes: ${c.formatInvite(code, publicKey)}`;
  expect(c.parseInvite(shared).code).toBe(code);
  expect(() => c.parseInvite('abc')).toThrow();
});

test('safety code matches on both phones and changes with a swapped key', () => {
  const [ann, bob, eve] = [c.generateKeyPair(), c.generateKeyPair(), c.generateKeyPair()];
  const code = c.safetyCode(ann.publicKey, bob.publicKey);
  expect(code).toBe(c.safetyCode(bob.publicKey, ann.publicKey));
  expect(code).not.toBe(c.safetyCode(ann.publicKey, eve.publicKey));
  expect(code).toMatch(/^([0-9A-F]{4} ){7}[0-9A-F]{4}$/);
});
