import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { Button, COLORS, confirm, Screen, useAction } from '../components/ui';
import { errorMessage } from '../services/errors';
import { useSession } from '../contexts/Session';
import { decrypt, deleteCard, getCard } from '../services/cards';
import { encodeBase64, encodeUTF8 } from '../services/crypto';
import type { Card } from '../types';

export default function ViewCardScreen({ route, navigation }: any) {
  const { cardId } = route.params;
  const { link } = useSession();
  const [card, setCard] = useState<Card | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [audio, setAudio] = useState<string | null>(null);
  const player = useAudioPlayer(audio);
  const { playing, didJustFinish } = useAudioPlayerStatus(player);
  const frame = useRef<View>(null);
  const { busy, run } = useAction();

  useEffect(() => {
    if (!link) return;
    let file: string | null = null;
    (async () => {
      const loaded = await getCard(cardId);
      const data = decrypt(loaded.sealed, link);
      if (loaded.card.type === 'text') {
        setText(encodeUTF8(data));
      } else {
        file = `${FileSystem.cacheDirectory}${cardId}.m4a`;
        await FileSystem.writeAsStringAsync(file, encodeBase64(data), { encoding: 'base64' });
        setAudio(file);
      }
      setCard(loaded.card);
    })().catch((error) => {
      Alert.alert('Could not open this card', errorMessage(error));
      navigation.goBack();
    });
    // The decrypted recording does not stay on disk.
    return () => {
      if (file) FileSystem.deleteAsync(file, { idempotent: true });
    };
  }, [cardId, link]);

  if (!card || !link) return <ActivityIndicator style={styles.loading} size="large" color={COLORS.primary} />;

  const snapshot = () => captureRef(frame, { format: 'png', quality: 1 });

  const save = () =>
    run(async () => {
      if (!(await MediaLibrary.requestPermissionsAsync(true)).granted) {
        throw new Error('Allow photo access to save the image');
      }
      await MediaLibrary.saveToLibraryAsync(await snapshot());
      Alert.alert('Saved', 'The image is in your gallery.');
    });

  const share = () => run(async () => Sharing.shareAsync(await snapshot(), { mimeType: 'image/png' }));

  const play = async () => {
    if (playing) return player.pause();
    if (didJustFinish) await player.seekTo(0);
    player.play();
  };

  const remove = () =>
    confirm('Delete this note?', 'Your partner will no longer be able to draw it.', 'Delete', () =>
      run(async () => {
        await deleteCard(cardId);
        navigation.goBack();
      }),
    );

  return (
    <Screen>
      <View ref={frame} collapsable={false} style={styles.card}>
        <Text style={styles.heart}>♥</Text>
        <Text style={styles.body}>{card.type === 'text' ? text : 'A voice note'}</Text>
        <Text style={styles.date}>LoveNotes · {card.createdAt.toLocaleDateString()}</Text>
      </View>
      {card.type === 'voice' && <Button label={playing ? 'Pause' : 'Play'} onPress={play} />}
      <Button label="Save as image" busy={busy} onPress={save} />
      <Button label="Share image" disabled={busy} onPress={share} />
      {card.creatorId === link.uid && <Button link color={COLORS.danger} label="Delete note" onPress={remove} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1 },
  card: { backgroundColor: '#eef2ff', borderRadius: 24, padding: 32, minHeight: 280, justifyContent: 'center', gap: 24 },
  heart: { fontSize: 32, color: COLORS.primary, textAlign: 'center' },
  body: { fontSize: 20, lineHeight: 30, color: COLORS.text, textAlign: 'center' },
  date: { fontSize: 12, color: COLORS.muted, textAlign: 'center' },
});
