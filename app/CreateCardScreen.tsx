import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import {
  requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState,
  RecordingPresets,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { Button, Input, Note, Screen, useAction } from '../components/ui';
import { useSession } from '../contexts/Session';
import { createCard, MAX_TEXT, MAX_VOICE_SECONDS, TEMPLATES } from '../services/cards';
import { decodeBase64, decodeUTF8 } from '../services/crypto';

// About 240 KB for a full minute, so it fits in one Firestore document.
const VOICE = { ...RecordingPresets.HIGH_QUALITY, sampleRate: 22050, numberOfChannels: 1, bitRate: 32000 };

export default function CreateCardScreen({ navigation }: any) {
  const { link } = useSession();
  const [type, setType] = useState<'text' | 'voice'>('text');
  const [text, setText] = useState('');
  const [uri, setUri] = useState<string | null>(null);
  const recorder = useAudioRecorder(VOICE);
  const { isRecording, durationMillis } = useAudioRecorderState(recorder, 250);
  const { busy, run } = useAction();

  const start = () =>
    run(async () => {
      if (!(await requestRecordingPermissionsAsync()).granted) {
        throw new Error('Allow microphone access to record');
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      setUri(null);
      await recorder.prepareToRecordAsync();
      recorder.record();
    });

  const stop = () =>
    run(async () => {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      setUri(recorder.uri);
    });

  useEffect(() => {
    if (isRecording && durationMillis >= MAX_VOICE_SECONDS * 1000) stop();
  }, [isRecording, durationMillis]);

  const save = () =>
    run(async () => {
      if (!link) throw new Error('You are not connected to a partner');
      const data =
        type === 'text'
          ? decodeUTF8(text.trim())
          : decodeBase64(await FileSystem.readAsStringAsync(uri!, { encoding: 'base64' }));
      await createCard(link, type, data);
      Alert.alert('Saved', 'Your note is in the deck.');
      navigation.goBack();
    });

  return (
    <Screen>
      <Button
        link
        label={type === 'text' ? 'Record a voice note instead' : 'Write a text note instead'}
        disabled={isRecording}
        onPress={() => setType(type === 'text' ? 'voice' : 'text')}
      />
      {type === 'text' ? (
        <View style={{ gap: 12 }}>
          {TEMPLATES.map((template) => (
            <Button link key={template} label={template} onPress={() => setText(`${template} `)} />
          ))}
          <Input
            placeholder="What would you like to say?"
            autoCapitalize="sentences"
            value={text}
            onChangeText={setText}
            multiline
            maxLength={MAX_TEXT}
          />
          <Note>{text.length}/{MAX_TEXT}</Note>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Button
            label={isRecording ? 'Stop recording' : uri ? 'Record again' : 'Start recording'}
            onPress={isRecording ? stop : start}
          />
          <Note>
            {isRecording
              ? `${Math.floor(durationMillis / 1000)}s / ${MAX_VOICE_SECONDS}s`
              : uri ? 'Recording ready' : `Up to ${MAX_VOICE_SECONDS} seconds`}
          </Note>
        </View>
      )}
      <Button
        label="Save note"
        busy={busy}
        disabled={type === 'text' ? !text.trim() : !uri || isRecording}
        onPress={save}
      />
    </Screen>
  );
}
