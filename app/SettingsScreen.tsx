import React, { useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { useAppLock } from '../components/AppLock';
import { Button, confirm, Heading, Input, Note, Screen, useAction } from '../components/ui';
import { ThemeMode, useTheme } from '../components/theme';
import { useSession } from '../contexts/Session';
import { changePassphrase, deleteAccount, logOut } from '../services/account';
import { MIN_PASSPHRASE } from '../services/crypto';
import { stopAlerts } from '../services/notify';
import { breakup } from '../services/partner';
import { PRIVACY_URL, VERSION } from '../services/release';

const THEMES: [ThemeMode, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];

export default function SettingsScreen() {
  const { profile, partner, safety } = useSession();
  const { colors, mode, setMode } = useTheme();
  const lock = useAppLock();
  const [passphrase, setPassphrase] = useState('');
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const { busy, run } = useAction();

  if (!profile) return null;

  const askBreakup = () =>
    confirm(
      'Break up?',
      'This ends the connection and permanently deletes all your shared notes, for both of you.',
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
      <Note>{profile.email}</Note>
      {partner && <Note>Connected with {partner.displayName || partner.email}</Note>}

      <Heading>Appearance</Heading>
      <View style={styles.themes}>
        {THEMES.map(([value, label]) => (
          <View key={value} style={styles.theme}>
            <Button variant={mode === value ? 'primary' : 'outline'} label={label} onPress={() => setMode(value)} />
          </View>
        ))}
      </View>

      <Heading>Privacy</Heading>
      <Button
        variant="outline"
        icon="finger-print-outline"
        label={lock.enabled ? 'Turn off app lock' : 'Lock with fingerprint'}
        onPress={() => run(() => lock.setEnabled(!lock.enabled))}
      />
      <Note>While locked screenshots are blocked. The phone's PIN works too.</Note>

      <Heading>Alerts</Heading>
      <Note>
        New notes are checked about every 15 minutes. Battery saving can delay this, and it stops if
        you force-stop the app.
      </Note>

      {safety && (
        <>
          <Heading>Safety code</Heading>
          <Text selectable style={[styles.safety, { color: colors.text }]}>{safety}</Text>
          <Note>
            Compare it with your partner, in person or on a call. If both phones show the same code,
            nobody can read your notes but the two of you. It changes when you pair again.
          </Note>
        </>
      )}

      <Heading>New passphrase</Heading>
      <Input placeholder={`At least ${MIN_PASSPHRASE} characters`} value={passphrase} onChangeText={setPassphrase} secureTextEntry />
      <Input placeholder="Your account password" value={current} onChangeText={setCurrent} secureTextEntry />
      <Button
        variant="outline"
        label="Change passphrase"
        busy={busy}
        disabled={passphrase.length < MIN_PASSPHRASE || !current}
        onPress={() =>
          run(async () => {
            await changePassphrase(profile.uid, passphrase, current);
            setPassphrase('');
            setCurrent('');
            Alert.alert('Saved', 'Use the new passphrase on your next phone.');
          })
        }
      />

      <Heading>Account</Heading>
      {profile.pairId && <Button variant="outline" danger label="Break up" disabled={busy} onPress={askBreakup} />}
      <Button
        variant="outline"
        label="Log out"
        disabled={busy}
        onPress={() =>
          run(async () => {
            await stopAlerts();
            await logOut();
          })
        }
      />

      <Heading>Delete account</Heading>
      <Input placeholder="Your password" value={password} onChangeText={setPassword} secureTextEntry />
      <Button danger label="Delete account" disabled={busy || !password} onPress={askDelete} />

      <Button variant="link" label="Privacy policy" onPress={() => Linking.openURL(PRIVACY_URL)} />
      <Note>LoveNotes {VERSION}</Note>
    </Screen>
  );
}

const styles = StyleSheet.create({
  themes: { flexDirection: 'row', gap: 8 },
  theme: { flex: 1 },
  safety: { fontFamily: 'monospace', fontSize: 20, textAlign: 'center' },
});
