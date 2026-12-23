import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Icon, Input, Note, Screen, Title, useAction } from '../components/ui';
import { useTheme } from '../components/theme';
import { resetPassword, signIn } from '../services/account';

export default function LoginScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, run } = useAction();
  const { colors } = useTheme();

  const reset = () =>
    run(async () => {
      if (!email.trim()) throw new Error('Enter your email first');
      await resetPassword(email.trim());
      Alert.alert('Check your email', 'If that account exists, a reset link is on its way.');
    });

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 8, marginTop: 40, marginBottom: 24 }}>
        <Icon name="mail-outline" size={56} color={colors.primary} />
        <Title>LoveNotes</Title>
        <Note center>Letters for two.</Note>
      </View>
      <Input placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <Input placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
      <Button label="Log in" busy={busy} disabled={!email.trim() || !password} onPress={() => run(() => signIn(email.trim(), password))} />
      <Button variant="link" label="Forgot your password?" onPress={reset} />
      <Button variant="outline" label="Create an account" onPress={() => navigation.navigate('Register')} />
    </Screen>
  );
}
