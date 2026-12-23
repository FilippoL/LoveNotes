import React, { useRef, useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import { Button, Input, Note, Screen, Title, useAction } from '../components/ui';
import { useSession } from '../contexts/Session';
import { resendVerification } from '../services/account';
import { auth } from '../services/firebase';
import { acceptInvite, createInvite } from '../services/partner';

export default function ConnectScreen({ navigation }: any) {
  const { profile, emailVerified, refreshVerification } = useSession();
  const [invite, setInvite] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const creating = useAction();
  const joining = useAction();
  const scanned = useRef(false); // the camera reports the same code many times

  const scan = async () => {
    const granted = permission?.granted || (await requestPermission()).granted;
    scanned.current = false;
    if (granted) setScanning(true);
    else Alert.alert('Camera needed', 'Allow camera access, or type the code instead.');
  };

  const connect = (text: string) => joining.run(() => acceptInvite(profile!, text));

  if (!emailVerified) {
    return (
      <Screen>
        <Title>Confirm your email</Title>
        <Note>Open the link we sent to {profile?.email}, then continue.</Note>
        <Button label="I have confirmed it" busy={joining.busy} onPress={() => joining.run(async () => {
          await refreshVerification();
          // Without this the button looks dead when the link has not been opened yet.
          if (!auth.currentUser?.emailVerified) throw new Error('Not confirmed yet. Open the link in the email, then try again.');
        })} />
        <Button link label="Send the link again" onPress={() => creating.run(resendVerification)} />
        <Button link label="Settings" onPress={() => navigation.navigate('Settings')} />
      </Screen>
    );
  }

  if (scanning) {
    return (
      <View style={styles.scanner}>
        <CameraView
          style={styles.scanner}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => {
            if (scanned.current) return;
            scanned.current = true;
            setScanning(false);
            setCode(data);
            connect(data);
          }}
        />
        <Button label="Cancel" onPress={() => setScanning(false)} />
      </View>
    );
  }

  return (
    <Screen>
      <Title>Connect with your partner</Title>
      <Note>One of you creates an invite, the other scans or types it.</Note>
      {invite ? (
        <View style={styles.invite}>
          <QRCode value={invite} size={220} />
          <Text selectable style={styles.code}>{invite}</Text>
          <Button label="Share invite" onPress={() => Share.share({ message: `Join me on LoveNotes: ${invite}` })} />
          <Note>Valid for 7 days, for one person.</Note>
        </View>
      ) : (
        <Button
          label="Create invite"
          busy={creating.busy}
          onPress={() => creating.run(async () => setInvite(await createInvite(profile!)))}
        />
      )}
      <Input placeholder="Partner's invite code" value={code} onChangeText={setCode} />
      <Button label="Connect" busy={joining.busy} disabled={!code.trim()} onPress={() => connect(code)} />
      <Button link label="Scan QR code" onPress={scan} />
      <Button link label="Settings" onPress={() => navigation.navigate('Settings')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scanner: { flex: 1 },
  invite: { alignItems: 'center', gap: 12 },
  code: { fontFamily: 'monospace', textAlign: 'center' },
});
