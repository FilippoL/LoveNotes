# Redesign and Second Feature Set Implementation Plan

> Executed inline in one session (superpowers:executing-plans).

**Goal:** Restyle the app with light and dark themes and add history,
reactions, photo notes, fingerprint lock, waveforms and local alerts.

**Spec:** docs/superpowers/specs/2026-12-23-redesign-and-features-design.md

**Architecture:** unchanged: Expo app, rules-only Firebase. A theme context
replaces the `COLORS` constant; everything that decides something (payload
format, waveform bars, "is this note new", clock offset) is a pure function
with a jest test.

## Global Constraints
- Light `#FAF6F0` bg, `#2B2024` ink, `#8E2C3B` primary, `#5E4356` second.
- Dark `#171214` bg, `#231B1E` surface, `#F3EAE4` text, `#B4495A` primary.
- No emoji, no gradients. Sealed payload stays at most 600,000 characters.
- No new backend, no paid plan. Rules deploy needs the owner's OK.

## Review Focus
- Voice note recorded by the old build still plays (no bars stored).
- Very tall or huge photo still lands under the size limit.
- Background check with no user, no key or no pair does nothing, quietly.
- First background check after install must not alert for old notes.
- Fingerprint lock on a phone with no screen lock must not lock the user out.

## Tasks
1. **Rules.** `photo` in card types; `reaction` (string, max 200, sealed)
   writable by the non-creator on a revealed card. Tests in
   `tests/rules/rules.test.mjs`: photo create allowed, `video` denied;
   reader reacts on revealed card; creator, unrevealed card and oversize
   reaction denied.
2. **Pure logic.** `services/media.ts`: `packVoice(audio, bars)`,
   `unpackVoice(bytes) -> {audio, bars}` (raw m4a passes through with
   `bars: []`), `toBars(levels, count)`; `services/time.ts`
   `remainingMs(lastDrawMs, serverNowMs)`; `services/news.ts`
   `isNewNote(newestMs, seenMs)`. Tests in `__tests__/`.
3. **Theme and UI kit.** `components/theme.tsx` (`ThemeProvider`,
   `useTheme() -> {colors, mode, setMode}`, stored in AsyncStorage);
   `components/ui.tsx` restyled, adds `IconButton`, `Tile`, `Waveform`.
   New `assets/icon.png`. `app.json` `userInterfaceStyle: automatic`.
4. **Cards data.** `services/cards.ts`: `CardType` adds `photo`,
   `react(cardId, text, link)`, server-time cooldown, live `watchCards`.
5. **Screens.** Home (unread count, live), new History, CreateCard (text,
   voice with live waveform, photo), ViewCard (playback waveform, photo,
   reaction, no image export for voice), Settings (theme, lock, alerts note,
   password before passphrase change), Connect (resend confirmation),
   Login, Register, KeySetup restyled.
6. **Lock.** `components/AppLock.tsx` with expo-local-authentication.
7. **Alerts.** `services/notify.ts`: draw-ready local notification and a
   background task (15 min) that alerts "A note is waiting".
8. **Proof.** jest, rules tests, typecheck, lint, Android export; docs and
   privacy text; fresh review of the branch; build on fworkstation.
