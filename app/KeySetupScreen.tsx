import React, { useState } from 'react';
import { Button, COLORS, confirm, Input, Note, Screen, Title, useAction } from '../components/ui';
import { useSession } from '../contexts/Session';
import { logOut, restoreKey, setUpAccount, startOver } from '../services/account';
import { MIN_PASSPHRASE } from '../services/crypto';

/** Creates the encryption key on first sign-in, or restores it on a new phone. */
export default function KeySetupScreen() {
  const { phase, user, profile, refreshKey } = useSession();
  const restoring = phase === 'needsKey';
  const [fresh, setFresh] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [again, setAgain] = useState('');
  const { busy, run } = useAction();
  const choosing = !restoring || fresh;

  const submit = () =>
    run(async () => {
      if (choosing && passphrase !== again) throw new Error('Passphrases do not match');
      if (!restoring) await setUpAccount(passphrase, user?.displayName ?? '');
      else if (fresh) await startOver(profile!, passphrase);
      else await restoreKey(profile!, passphrase);
      await refreshKey();
    });

  const askStartOver = () =>
    confirm(
      'Start over?',
      'This ends your current pairing and permanently deletes its cards for both of you.',
      'Start over',
      () => {
        setFresh(true);
        setPassphrase('');
      },
    );

  return (
    <Screen>
      <Title>{choosing ? 'Choose a passphrase' : 'Restore your key'}</Title>
      <Note>
        {choosing
          ? `It protects your cards and gets them back on a new phone. At least ${MIN_PASSPHRASE} characters, different from your password. Nobody can reset it.`
          : 'This phone does not have your key yet. Enter your passphrase.'}
      </Note>
      <Input placeholder="Passphrase" value={passphrase} onChangeText={setPassphrase} secureTextEntry />
      {choosing && <Input placeholder="Confirm passphrase" value={again} onChangeText={setAgain} secureTextEntry />}
      <Button
        label={choosing ? 'Save' : 'Restore'}
        busy={busy}
        disabled={passphrase.length < (choosing ? MIN_PASSPHRASE : 1)}
        onPress={submit}
      />
      {busy && <Note>Protecting your key. This can take a little while.</Note>}
      {restoring && !fresh && <Button link color={COLORS.danger} label="I forgot my passphrase" onPress={askStartOver} />}
      <Button link label="Log out" onPress={() => run(logOut)} />
    </Screen>
  );
}
