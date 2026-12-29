# LoveNotes

A private Android app for two people to exchange text, voice and photo notes, end-to-end
encrypted. Write notes into a deck; your partner draws a new one every 15 minutes, and
notes already drawn stay in History. Built for personal use; first committed in December
2025, with releases since December 2026.

## Install

Download the APK from [Releases](https://github.com/FilippoL/LoveNotes/releases)
and open it on your phone. Android will ask you to allow installs from your
browser.

## How it works

- Expo (React Native) app, Firebase Authentication and Firestore on the free
  Spark plan. There is no server code: [`firestore.rules`](firestore.rules)
  enforces pairing, the cooldown and who reads what.
- Notes are encrypted with TweetNaCl using a key both partners derive from each
  other's public keys.
- The private key stays in the Android Keystore. A copy encrypted with your
  passphrase lets you move to a new phone.
- Limits: 100 notes per person, 200 characters of text, 60 seconds of voice,
  photos resized to fit. New notes and invites at most every 20 seconds.
- Alerts are local: the app checks for new notes about every 15 minutes.

The invite proves the inviter's key to the person accepting it, but not the
reverse. Partners should compare the safety code in Settings once: matching codes
mean nobody, including whoever runs the database, swapped a key.

## Develop

Needs Node 22 or later, Java 25 for the rules emulator, and the Android SDK to run
on a device. Expo Go is not supported.

```bash
npm install
cp .env.example .env   # fill in from your Firebase project
npm run android
```

Checks:

```bash
npm run typecheck && npm run lint && npm test && npm run test:rules
```

## Layout

- `app/` - screens
- `services/` - crypto, keys, cards, media and Firebase access
- `components/`, `contexts/` - shared UI and session state
- `__tests__/`, `tests/rules/` - unit and security-rule tests

## Deploy

See [docs/firebase-setup.md](docs/firebase-setup.md) for the Firebase project and
[docs/release.md](docs/release.md) for publishing an APK.

[Privacy policy](PRIVACY.md)

## License

MIT, see [LICENSE](LICENSE).
