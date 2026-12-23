# LoveNotes privacy policy

LoveNotes is a free app for two people to exchange notes. It has no ads, no
analytics and no tracking.

## What is stored

In Google Firebase (Authentication and Firestore):

- your email address and, if you give one, your display name;
- your public key, and your private key encrypted with your passphrase;
- which account you are paired with;
- your notes, encrypted on your phone before upload;
- for each note: who wrote it, whether it is text, voice or a photo, when it was
  made, whether it has been drawn and whether it was answered;
- the time of your last draw and of your last write (to limit abuse).

On your phone: your private key, and your partner's public key.

## Who can read it

Note contents can be read only by you and your partner. The person running this
service can see the other data listed above, but not the text, audio, photos or
replies. Your passphrase is never sent anywhere. A weak passphrase can be guessed
by someone who obtains the database, so choose a long one.

## Other services

At start-up the app asks GitHub whether a newer version exists. Google and
GitHub see your IP address as with any internet request.

## Alerts

Alerts are made on your phone. To notice a new note, the app asks Firestore about
every 15 minutes. No push service is used.

## Deleting your data

Break up to delete all shared notes. Use Settings, Delete account, to delete your
account and its data.

## Contact

Open an issue at https://github.com/FilippoL/LoveNotes/issues. Do not include
private information in it.
