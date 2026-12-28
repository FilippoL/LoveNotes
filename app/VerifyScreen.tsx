import React from 'react';
import { Alert } from 'react-native';
import { Button, Note, Screen, Title, useAction } from '../components/ui';
import { useSession } from '../contexts/Session';
import { logOut, resendVerification } from '../services/account';
import { auth } from '../services/firebase';

export default function VerifyScreen() {
  const { user, refreshVerification } = useSession();
  const checking = useAction();
  const sending = useAction();

  const check = () =>
    checking.run(async () => {
      await refreshVerification();
      // Without this the button looks dead when the link has not been opened yet.
      if (!auth.currentUser?.emailVerified) {
        throw new Error('Not confirmed yet. Open the link in the email, then try again.');
      }
    });

  const resend = () =>
    sending.run(async () => {
      await resendVerification();
      Alert.alert('Sent', 'Check your inbox and the spam folder.');
    });

  return (
    <Screen>
      <Title>Confirm your email</Title>
      <Note>Open the link we sent to {user?.email}, then continue.</Note>
      <Button label="I have confirmed it" busy={checking.busy} onPress={check} />
      <Button variant="outline" label="Send the link again" busy={sending.busy} onPress={resend} />
      <Button variant="link" label="Log out" onPress={() => checking.run(logOut)} />
    </Screen>
  );
}
