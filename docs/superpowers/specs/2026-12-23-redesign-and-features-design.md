# Redesign and second feature set

## Why
The app works but looks and feels basic. It should feel like an elegant
place for letters between two people, not a demo.

Not goals: a backend server, a paid Firebase plan, instant push
notifications, emoji or cartoon styling, iOS.

## Look: love letters, restrained
- Light: cream background `#FAF6F0`, ink `#2B2024`, wine `#8E2C3B` as the
  main colour, a muted plum `#5E4356` as the second.
- Dark: background `#171214`, surfaces `#231B1E`, text `#F3EAE4`, wine
  lifted to `#B4495A`.
- Serif headings (Android's built-in serif), plain sans for everything else.
- Thin line icons, white on the coloured surfaces. No emoji, no gradients,
  no drop shadows heavier than a hairline. The two PNG pictures go.
- New launcher icon: white line envelope on wine.
- Theme: follows the phone by default; Settings offers System, Light, Dark.

## Voice notes
- Live waveform while recording, drawn from the recorder's level meter.
- The same bars on playback, filling as it plays. They are saved encrypted
  with the recording. Older notes show a flat line.

## Features
- **Unread and history.** Home shows how many notes are waiting. A History
  screen lists received and written notes. Home updates live.
- **Reaction.** On a received note: a heart, or a reply of up to 50
  characters. One per note, encrypted, visible to the writer.
- **Photo notes.** Camera or gallery, resized on the phone until the
  encrypted note fits the existing 600,000 character limit. Metadata such
  as location is dropped by the re-encode. "Save" and "Share" export the
  photo itself.
- **Fingerprint lock.** Off by default. When on, the app asks on opening and
  after a minute in the background, and hides its preview in the recent
  apps list. Falls back to the phone's PIN.

## Notifications
- **Draw available:** a local notification scheduled when the cooldown
  starts.
- **New note:** a background check about every 15 minutes (the Android
  minimum) asks Firestore whether there is a newer note from the partner.
  It reads no content. The notification says only "A note is waiting".
  Android may delay this for hours under battery saving, and it stops if the
  app is force-stopped. Settings says so.

## Fixes from the audit
- Delete the recording file after saving or leaving the screen, and the
  exported images after sharing.
- Countdown based on server time, not the phone clock.
- No "Save as image" for voice notes.
- Confirm when the verification link is sent again.
- Changing the passphrase asks for the account password.

Left open: nothing stops a stranger from creating accounts and using up the
free quota. Firebase App Check needs a native Firebase SDK, which is a
separate migration.

## Approaches for the new-note alert
| Way | Trade-off |
| --- | --- |
| Partner's phone sends a push through Expo | Arrives at once; needs an Expo account and Firebase messaging set up |
| Cloud Function | Arrives at once; needs the paid plan |
| **Periodic check (chosen)** | Nothing to set up; late or missed alerts |

## Changes to stored data
Security rules must allow the `photo` card type and a reaction written by
the reader of a revealed note, each with rule tests. The rules have to be
deployed to `lovenotes-dev`. Both phones need the new app: the old one
cannot open photo notes.

## Left to the builder
New packages are Expo's own modules (notifications, background task, local
authentication, image picker and manipulator, vector icons). Screen layout
details, payload format and file structure.
