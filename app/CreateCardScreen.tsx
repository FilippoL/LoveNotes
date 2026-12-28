import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, View } from 'react-native';
import {
  requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState,
  RecordingPresets,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { Button, Input, Note, Screen, useAction, Waveform } from '../components/ui';
import { useSession } from '../contexts/Session';
import { createCard, MAX_TEXT, MAX_VOICE_SECONDS, TEMPLATES } from '../services/cards';
import { decodeBase64, decodeUTF8 } from '../services/crypto';
import { packVoice, toBars } from '../services/media';
import { choosePhoto } from '../services/photo';
import type { CardType } from '../types';

// About 240 KB for a full minute, so it fits in one Firestore document.
const VOICE = {
  ...RecordingPresets.HIGH_QUALITY, sampleRate: 22050, numberOfChannels: 1, bitRate: 32000,
  isMeteringEnabled: true,
};
const BARS = 40;

const remove = (uri: string | null) => {
  if (uri) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
};

export default function CreateCardScreen({ navigation }: any) {
  const { link } = useSession();
  const [type, setType] = useState<CardType>('text');
  const [text, setText] = useState('');
  const [uri, setUri] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null); // base64 JPEG
  const [levels, setLevels] = useState<number[]>([]);
  const recorder = useAudioRecorder(VOICE);
  const state = useAudioRecorderState(recorder, 100);
  const { isRecording, durationMillis } = state;
  const stopping = useRef(false);
  const { busy, run } = useAction();

  // The unsealed recording must not outlive this screen.
  const recorded = useRef<string | null>(null);
  useEffect(() => () => remove(recorded.current), []);

  useEffect(() => {
    if (isRecording && state.metering !== undefined) setLevels((all) => [...all, state.metering!]);
  }, [durationMillis]);

  const start = () =>
    run(async () => {
      if (!(await requestRecordingPermissionsAsync()).granted) {
        throw new Error('Allow microphone access to record');
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      remove(uri);
      setUri(null);
      setLevels([]);
      stopping.current = false;
      await recorder.prepareToRecordAsync();
      recorded.current = recorder.uri; // known now, so leaving mid-recording cleans up too
      recorder.record();
    });

  const stop = () => {
    if (stopping.current) return; // the time limit and a tap can coincide
    stopping.current = true;
    run(async () => {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      setUri(recorder.uri);
    });
  };

  useEffect(() => {
    if (isRecording && durationMillis >= MAX_VOICE_SECONDS * 1000) stop();
  }, [isRecording, durationMillis]);

  const pick = (camera: boolean) =>
    run(async () => {
      const chosen = await choosePhoto(camera);
      if (chosen) setPhoto(chosen);
    });

  const save = () =>
    run(async () => {
      if (!link) throw new Error('You are not connected to a partner');
      let data: Uint8Array;
      if (type === 'text') data = decodeUTF8(text.trim());
      else if (type === 'photo') data = decodeBase64(photo!);
      else {
        const audio = decodeBase64(await FileSystem.readAsStringAsync(uri!, { encoding: 'base64' }));
        data = packVoice(audio, toBars(levels, BARS));
      }
      await createCard(link, type, data);
      Alert.alert('Saved', 'Your note is in the deck.');
      navigation.goBack();
    });

  const ready = type === 'text' ? !!text.trim() : type === 'photo' ? !!photo : !!uri && !isRecording;
  const kind = (value: CardType, label: string) => (
    <View style={{ flex: 1 }}>
      <Button
        variant={type === value ? 'primary' : 'outline'}
        label={label}
        disabled={isRecording}
        onPress={() => setType(value)}
      />
    </View>
  );

  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {kind('text', 'Write')}
        {kind('voice', 'Voice')}
        {kind('photo', 'Photo')}
      </View>
      {type === 'text' && (
        <View style={{ gap: 12 }}>
          <Input
            placeholder="What would you like to say?"
            autoCapitalize="sentences"
            value={text}
            onChangeText={setText}
            multiline
            maxLength={MAX_TEXT}
          />
          <Note>{text.length}/{MAX_TEXT}</Note>
          {!text && TEMPLATES.map((template) => (
            <Button variant="link" key={template} label={template} onPress={() => setText(`${template} `)} />
          ))}
        </View>
      )}
      {type === 'voice' && (
        <View style={{ gap: 12 }}>
          {/* The newest levels while recording, the whole note afterwards. */}
          <Waveform bars={isRecording ? toBars(levels.slice(-BARS), BARS) : toBars(levels, BARS)} progress={uri || isRecording ? 1 : 0} />
          <Note center>
            {isRecording
              ? `${Math.floor(durationMillis / 1000)}s / ${MAX_VOICE_SECONDS}s`
              : uri ? 'Recording ready' : `Up to ${MAX_VOICE_SECONDS} seconds`}
          </Note>
          <Button
            variant="outline"
            icon={isRecording ? 'stop-outline' : 'mic-outline'}
            label={isRecording ? 'Stop recording' : uri ? 'Record again' : 'Start recording'}
            onPress={isRecording ? stop : start}
          />
        </View>
      )}
      {type === 'photo' && (
        <View style={{ gap: 12 }}>
          {!!photo && (
            <Image source={{ uri: `data:image/jpeg;base64,${photo}` }} style={{ aspectRatio: 1, borderRadius: 14 }} resizeMode="contain" />
          )}
          <Button variant="outline" icon="camera-outline" label="Take a photo" onPress={() => pick(true)} />
          <Button variant="outline" icon="image-outline" label="Choose from gallery" onPress={() => pick(false)} />
        </View>
      )}
      <Button label="Save note" busy={busy} disabled={!ready} onPress={save} />
    </Screen>
  );
}
