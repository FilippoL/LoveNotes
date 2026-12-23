import React, { useRef, useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'react-native-qrcode-svg';
import { Button, Heading, Input, Note, Screen, Title, useAction } from '../components/ui';
import { useTheme } from '../components/theme';
import { useSession } from '../contexts/Session';
import { acceptInvite, createInvite } from '../services/partner';

export default function ConnectScreen({ navigation }: any) {
  const { profile } = useSession();
  const { colors } = useTheme();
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
          {/* Scanners need dark on light, in either theme. */}
          <View style={styles.qr}>
            <QRCode value={invite} size={220} />
          </View>
          <Text selectable style={[styles.code, { color: colors.text }]}>{invite}</Text>
          <Button label="Share invite" icon="share-outline" onPress={() => Share.share({ message: `Join me on LoveNotes: ${invite}` })} />
          <Note>Valid for 7 days, for one person.</Note>
        </View>
      ) : (
        <Button
          label="Create invite"
          icon="qr-code-outline"
          busy={creating.busy}
          onPress={() => creating.run(async () => setInvite(await createInvite(profile!)))}
        />
      )}
      <Heading>I have an invite</Heading>
      <Input placeholder="Partner's invite code" value={code} onChangeText={setCode} />
      <Button label="Connect" busy={joining.busy} disabled={!code.trim()} onPress={() => connect(code)} />
      <Button variant="outline" label="Scan QR code" icon="camera-outline" onPress={scan} />
      <Button variant="link" label="Settings" onPress={() => navigation.navigate('Settings')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scanner: { flex: 1 },
  invite: { alignItems: 'center', gap: 12 },
  qr: { backgroundColor: '#fff', padding: 16, borderRadius: 14 },
  code: { fontFamily: 'monospace', textAlign: 'center' },
});
