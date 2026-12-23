import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { Button, confirm, Icon, Input, Note, Screen, useAction, Waveform } from '../components/ui';
import { SERIF, useTheme } from '../components/theme';
import { useSession } from '../contexts/Session';
import { decrypt, deleteCard, getCard, MAX_REPLY, react, readReaction } from '../services/cards';
import { encodeBase64, encodeUTF8 } from '../services/crypto';
import { errorMessage } from '../services/errors';
import { toBars, unpackVoice } from '../services/media';
import type { Card } from '../types';

export default function ViewCardScreen({ route, navigation }: any) {
  const { cardId } = route.params;
  const { link } = useSession();
  const { colors } = useTheme();
  const [card, setCard] = useState<Card | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null); // base64 JPEG
  const [audio, setAudio] = useState<string | null>(null);
  const [bars, setBars] = useState<number[]>([]);
  const [reaction, setReaction] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const player = useAudioPlayer(audio, { updateInterval: 100 });
  const { playing, didJustFinish, currentTime, duration } = useAudioPlayerStatus(player);
  const frame = useRef<View>(null);
  const files = useRef<string[]>([]);
  const { busy, run } = useAction();

  const gone = useRef(false);
  const discard = (file: string) => FileSystem.deleteAsync(file, { idempotent: true }).catch(() => {});

  // Nothing unsealed stays on disk after leaving.
  useEffect(
    () => () => {
      gone.current = true;
      files.current.forEach(discard);
    },
    [],
  );

  const writeFile = async (name: string, base64: string) => {
    const file = `${FileSystem.cacheDirectory}${name}`;
    files.current.push(file);
    await FileSystem.writeAsStringAsync(file, base64, { encoding: 'base64' });
    if (gone.current) await discard(file); // left while it was being written
    return file;
  };

  useEffect(() => {
    if (!link) return;
    (async () => {
      const loaded = await getCard(cardId);
      const data = decrypt(loaded.sealed, link);
      if (loaded.card.type === 'text') setText(encodeUTF8(data));
      else if (loaded.card.type === 'photo') setPhoto(encodeBase64(data));
      else {
        const voice = unpackVoice(data);
        setBars(voice.bars.length ? voice.bars : toBars([-45], 40));
        setAudio(await writeFile(`${cardId}.m4a`, encodeBase64(voice.audio)));
      }
      setReaction(readReaction(loaded.card, link));
      setCard(loaded.card);
    })().catch((error) => {
      Alert.alert('Could not open this note', errorMessage(error));
      navigation.goBack();
    });
  }, [cardId, link]);

  if (!card || !link) return <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />;

  const mine = card.creatorId === link.uid;

  /** The photo itself, or a picture of the written note. */
  const picture = async () => {
    if (card.type === 'photo') return writeFile(`${cardId}.jpg`, photo!);
    const file = await captureRef(frame, { format: 'png', quality: 1 });
    files.current.push(file);
    return file;
  };

  const save = () =>
    run(async () => {
      if (!(await MediaLibrary.requestPermissionsAsync(true)).granted) {
        throw new Error('Allow photo access to save the image');
      }
      await MediaLibrary.saveToLibraryAsync(await picture());
      Alert.alert('Saved', 'The image is in your gallery.');
    });

  const share = () =>
    run(async () =>
      Sharing.shareAsync(await picture(), { mimeType: card.type === 'photo' ? 'image/jpeg' : 'image/png' }),
    );

  const play = async () => {
    if (playing) return player.pause();
    if (didJustFinish) await player.seekTo(0);
    player.play();
  };

  const answer = (words: string) =>
    run(async () => {
      await react(cardId, words, link);
      setReaction(words.trim());
    });

  const remove = () =>
    confirm('Delete this note?', 'Your partner will no longer be able to open it.', 'Delete', () =>
      run(async () => {
        await deleteCard(cardId);
        navigation.goBack();
      }),
    );

  return (
    <Screen>
      <View ref={frame} collapsable={false} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.center}>
          <Icon name="heart-outline" size={28} color={colors.primary} />
        </View>
        {card.type === 'text' && <Text style={[styles.body, { color: colors.text }]}>{text}</Text>}
        {card.type === 'photo' && (
          <Image source={{ uri: `data:image/jpeg;base64,${photo}` }} style={styles.photo} resizeMode="contain" />
        )}
        {card.type === 'voice' && <Waveform bars={bars} progress={duration ? currentTime / duration : 0} />}
        <Text style={[styles.date, { color: colors.muted }]}>LoveNotes · {card.createdAt.toLocaleDateString()}</Text>
      </View>

      {card.type === 'voice' && (
        <Button label={playing ? 'Pause' : 'Play'} icon={playing ? 'pause-outline' : 'play-outline'} onPress={play} />
      )}

      {reaction !== null && (
        <View style={styles.reaction}>
          <Icon name="heart" color={colors.primary} />
          <Text style={[styles.replyText, { color: colors.text }]}>
            {reaction || (mine ? 'Your partner sent a heart' : 'You sent a heart')}
          </Text>
        </View>
      )}
      {reaction === null && !mine && (
        <View style={{ gap: 10 }}>
          <Input placeholder="A short reply (optional)" autoCapitalize="sentences" value={reply} onChangeText={setReply} maxLength={MAX_REPLY} />
          <Button
            variant="outline"
            icon="heart-outline"
            label={reply.trim() ? 'Send reply' : 'Send a heart'}
            disabled={busy}
            onPress={() => answer(reply)}
          />
        </View>
      )}
      {reaction === null && mine && <Note center>{card.revealed ? 'Opened by your partner' : 'Not opened yet'}</Note>}

      {card.type !== 'voice' && (
        <>
          <Button variant="outline" icon="download-outline" label="Save as image" busy={busy} onPress={save} />
          <Button variant="outline" icon="share-outline" label="Share image" disabled={busy} onPress={share} />
        </>
      )}
      {mine && <Button variant="link" danger icon="trash-outline" label="Delete note" onPress={remove} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 28, minHeight: 280, justifyContent: 'center', gap: 24 },
  center: { alignItems: 'center' },
  body: { fontFamily: SERIF, fontSize: 22, lineHeight: 33, textAlign: 'center' },
  photo: { aspectRatio: 1, width: '100%' },
  date: { fontSize: 12, textAlign: 'center' },
  reaction: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  replyText: { fontFamily: SERIF, fontSize: 18, flexShrink: 1 },
});
