# LoveNotes: production APK design

## Intent

A multiuser Android app, distributed as an APK through GitHub, that two
partners use to exchange end-to-end encrypted text and voice cards. It has to
be safe for strangers to use and cost nothing to run.

## Goals

- Register, pair, write, draw, listen, share and break up all work.
- Runs entirely on the Firebase free (Spark) plan.
- A lost or new phone does not lose the account.
- QR scanning and save-as-image work.
- A tagged commit produces a signed APK on GitHub Releases.

## Non-goals

Phone login, iOS, web, push notifications, offline mode, Play Store release,
Cloud Functions, Firebase Storage, Android developer verification.

## Anti-goals

- Anything that can generate a bill.
- One user reading, pairing or modifying another user's data.
- Showing success for something that did not persist.

## Constraints

- Spark plan limits apply. Reads (50k) and writes (20k) reset daily; storage
  (about 1 GiB) is a total for all users. It never bills.
- Firestore documents are capped at 1 MiB.
- No existing data or Firebase project, so no migration.

## Approaches

| Option | Trade-off | Result |
|---|---|---|
| Security rules only, no server code | Rules carry all the logic and need thorough tests; free | Picked |
| Cloud Functions for pairing, draw, breakup | Simpler to reason about, but needs the paid plan | Rejected on cost |
| Native Android rewrite | Throws away working screens | Rejected |

Account recovery:

| Option | Trade-off | Result |
|---|---|---|
| Passphrase-encrypted key backup | Losing phone and passphrase loses the cards | Picked |
| Partner re-encrypts for the new phone | Fails after a breakup | Rejected |
| Server holds the key | Operator could read cards | Rejected |

## Design

Stack: the current Expo app and Firebase JS SDK, with email/password auth and
Firestore.

### Data

| Path | Contents | Who can read |
|---|---|---|
| `users/{uid}` | email, display name, public key, `pairId` | self, partner |
| `users/{uid}/private/keyBackup` | salt, nonce, encrypted private key | self |
| `users/{uid}/private/draw` | `lastDrawAt`, `cardId` | self |
| `invites/{code}` | inviter uid, display name, public key, expiry | get by code, no listing |
| `pairs/{pairId}` | the two uids, invite code used | members |
| `cards/{cardId}` | pair, creator, type, `isRead`, `revealed`, date | members |
| `cards/{cardId}/content/body` | ciphertext | creator; partner once `revealed` |

`pairId` is random for every pairing. Connection state is just whether
`pairId` is set.

### Rules

Every multi-document change is one batched write that the rules check as a
whole with `getAfter`.

- **Pair:** valid unexpired invite from the other member, neither user already
  paired, both users updated, invite deleted.
- **Draw:** `lastDrawAt` equals server time and is at least 15 minutes after the
  previous one; only a card created by the partner can be marked read and
  revealed. Content stays unreadable until then, so a modified client cannot
  skip the cooldown.
- **Breakup:** both users cleared and the pair deleted together.
- Everything else is denied.

### Keys

- Private key moves from AsyncStorage to `expo-secure-store`, stored per uid.
- At sign-up the user sets a passphrase (at least 12 characters, separate from
  the password). The key is encrypted with a scrypt-derived key and backed up.
- Signing in on a phone without the key asks for the passphrase. A user is not
  let into the app without a key.
- Forgotten passphrase with the key still on the phone: set a new one.
- The invite text and QR carry a fingerprint of the inviter's public key, which
  the accepting phone verifies. Known limit: the inviter does not verify the
  accepter's key the same way, so whoever controls the database could swap it.

### Features

- **Draw:** only the partner's cards; the cycle resets once all have been read.
- **Voice:** 60 seconds, mono AAC at 32 kbps (about 320 KB stored), recorded
  with `expo-audio` in place of the deprecated `expo-av`.
- **QR:** scan with `expo-camera`; manual entry stays.
- **Save as image:** render the card with `react-native-view-shot` and save to
  the gallery. Share sends that image. A voice card's image shows that it is a
  voice note, not the audio.
- **Breakup:** deletes the pair's cards for both people, after a confirmation
  that says so.
- **Account:** forgot-password link and in-app account deletion (breakup, user
  data, auth account).
- **Privacy policy:** `PRIVACY.md`, linked from Settings.

### Release

- GitHub Actions runs lint, type check, app tests and rules tests against the
  emulator.
- On a version tag it runs `expo prebuild` and a Gradle release build (no EAS),
  signs it and attaches the APK to a GitHub Release.
- The keystore lives in GitHub secrets, with an offline copy kept by the owner.
  Losing it means users must uninstall to update.
- Firebase client config is passed as GitHub variables.
- Rules and indexes are deployed by hand, not on push.
- `functions/`, `storage.rules`, `eas.json` and unused dependencies are removed.
  README and memory-bank are updated to match.

## Added after audit

These override anything above that disagrees.

- Email verification is required to create an invite or pair.
- One active invite per user (`activeInvite`), expiry 7 days from server time.
- At most 100 cards per person per pairing: ids are `{pairId}_{uid}_{0-99}`.
  Creators can delete their own cards. Field sizes are capped.
- Unpaired users' documents are readable only by themselves.
- The draw record can only be deleted together with the account.
- The recipient may return revealed cards to unread; `revealed` never reverts.
- Breakup marks the pair `ending`, deletes cards and bodies, then unpairs.
  Either member can resume it.
- Losing phone and passphrase: "Start over" breaks up and creates a new key.
- Sign-up resumes if the user document is missing. Deletion asks for the
  password first.
- scrypt N=2^15, r=8, p=3 as a floor, stored with the backup.
- Invite fingerprint is 128 bits; the partner's key is pinned on the phone.
- Settings shows a 128-bit safety code over both public keys, for partners to
  compare. It closes the one-way check of the invite.
- CI re-signs the APK with the release key and sets `versionCode`.
- The app checks GitHub Releases at launch and offers the update.
- No draw history collection: recent cards are the revealed ones.

## Build order

1. Get the current app installing and running.
2. Data model, rules and rules tests.
3. Keys and recovery.
4. Features.
5. Release pipeline and docs.

## Done when

- Rules tests show that a stranger cannot read or write another pair's data,
  list invites, or draw inside the cooldown.
- Two accounts on two devices complete the full flow from a release APK,
  including restore on a reinstalled phone.

## Left to the builder

Screen layout for the new steps, the card image design, scrypt parameters
(measured on a real phone) and test structure.

## Needed from the owner

A Firebase project (Spark plan) with email/password auth and Firestore enabled,
`firebase login` on the build machine, and a second device or emulator.
