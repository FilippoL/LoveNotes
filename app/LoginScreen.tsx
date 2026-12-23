import React, { useState } from 'react';
import { Alert } from 'react-native';
import { Button, Input, Note, Screen, Title, useAction } from '../components/ui';
import { resetPassword, signIn } from '../services/account';

export default function LoginScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, run } = useAction();

  const forgot = () =>
    run(async () => {
      if (!email.trim()) throw new Error('Enter your email first');
      await resetPassword(email.trim());
      Alert.alert('Check your email', 'If that account exists, a reset link is on its way.');
    });

  return (
    <Screen>
      <Title>LoveNotes</Title>
      <Note>Sign in to continue</Note>
      <Input placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <Input placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
      <Button label="Sign in" busy={busy} disabled={!email || !password} onPress={() => run(() => signIn(email.trim(), password))} />
      <Button link label="Forgot password?" onPress={forgot} />
      <Button link label="Create an account" onPress={() => navigation.navigate('Register')} />
    </Screen>
  );
}
