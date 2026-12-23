import React, { useCallback, useState } from 'react';
import { Alert, Linking, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, COLORS, confirm, Input, Note, Screen, Title, useAction } from '../components/ui';
import { useSession } from '../contexts/Session';
import { changePassphrase, deleteAccount, logOut } from '../services/account';
import { MAX_CARDS, myCards } from '../services/cards';
import { MIN_PASSPHRASE } from '../services/crypto';
import { breakup } from '../services/partner';
import { PRIVACY_URL, VERSION } from '../services/release';
import type { Card } from '../types';

export default function SettingsScreen({ navigation }: any) {
  const { profile, partner, link, safety } = useSession();
  const [mine, setMine] = useState<Card[]>([]);
  const [passphrase, setPassphrase] = useState('');
  const [password, setPassword] = useState('');
  const { busy, run } = useAction();

  useFocusEffect(
    useCallback(() => {
      if (link) myCards(link).then(setMine).catch(() => setMine([]));
    }, [link]),
  );

  if (!profile) return null;

  const askBreakup = () =>
    confirm(
      'Break up?',
      'This ends the connection and permanently deletes all your shared cards, for both of you.',
      'Break up',
      () => run(() => breakup(profile.pairId!)),
    );

  const askDelete = () =>
    confirm(
      'Delete account?',
      'Your account and key are deleted. If you are paired, all shared cards are deleted for both of you.',
      'Delete',
      () => run(() => deleteAccount(profile, password)),
    );

  return (
    <Screen>
      <Title>Account</Title>
      <Note>{profile.email}</Note>
      {partner && <Note>Connected with {partner.displayName || partner.email}</Note>}

      {safety && (
        <>
          <Title>Safety code</Title>
          <Text selectable style={styles.safety}>{safety}</Text>
          <Note>
            Compare it with your partner, in person or on a call. If both phones show the same code,
            nobody can read your notes but the two of you. It changes when you pair again.
          </Note>
        </>
      )}

      {link && (
        <>
          <Title>Your notes ({mine.length}/{MAX_CARDS})</Title>
          {mine.map((card) => (
            <Button
              link
              key={card.id}
              label={`${card.type === 'voice' ? 'Voice note' : 'Note'} from ${card.createdAt.toLocaleString()}`}
              onPress={() => navigation.navigate('ViewCard', { cardId: card.id })}
            />
          ))}
        </>
      )}

      <Title>New passphrase</Title>
      <Input placeholder={`At least ${MIN_PASSPHRASE} characters`} value={passphrase} onChangeText={setPassphrase} secureTextEntry />
      <Button
        label="Change passphrase"
        busy={busy}
        disabled={passphrase.length < MIN_PASSPHRASE}
        onPress={() =>
          run(async () => {
            await changePassphrase(profile.uid, passphrase);
            setPassphrase('');
            Alert.alert('Saved', 'Use the new passphrase on your next phone.');
          })
        }
      />

      {profile.pairId && <Button label="Break up" color={COLORS.danger} disabled={busy} onPress={askBreakup} />}
      <Button label="Log out" disabled={busy} onPress={() => run(logOut)} />

      <Title>Delete account</Title>
      <Input placeholder="Your password" value={password} onChangeText={setPassword} secureTextEntry />
      <Button label="Delete account" color={COLORS.danger} disabled={busy || !password} onPress={askDelete} />

      <Button link label="Privacy policy" onPress={() => Linking.openURL(PRIVACY_URL)} />
      <Note>LoveNotes {VERSION}</Note>
    </Screen>
  );
}

const styles = StyleSheet.create({
  safety: { fontFamily: 'monospace', fontSize: 20, textAlign: 'center', color: COLORS.text },
});
