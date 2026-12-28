import React, { useState } from 'react';
import { Button, Input, Note, Screen, Title, useAction } from '../components/ui';
import { register } from '../services/account';

export default function RegisterScreen({ navigation }: any) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const { busy, run } = useAction();

  const submit = () =>
    run(async () => {
      if (password !== again) throw new Error('Passwords do not match');
      await register(email.trim(), password, name.trim());
    });

  return (
    <Screen>
      <Title>Create account</Title>
      <Note>We will send a link to confirm your email.</Note>
      <Input placeholder="Display name (optional)" value={name} onChangeText={setName} autoCapitalize="words" maxLength={50} />
      <Input placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <Input placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
      <Input placeholder="Confirm password" value={again} onChangeText={setAgain} secureTextEntry autoComplete="new-password" />
      <Button label="Create account" busy={busy} disabled={!email || password.length < 6} onPress={submit} />
      <Button variant="link" label="I already have an account" onPress={() => navigation.navigate('Login')} />
    </Screen>
  );
}
