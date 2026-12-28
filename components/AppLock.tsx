import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import { Button, Icon, Screen, Title } from './ui';
import { useTheme } from './theme';

const GRACE_MS = 60000;

const Context = createContext<{ enabled: boolean; setEnabled: (on: boolean) => Promise<void> }>({
  enabled: false, setEnabled: async () => {},
});
export const useAppLock = () => useContext(Context);

/** A phone without any screen lock cannot be asked, and must not be locked out. */
const canAsk = async () =>
  (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;

const ask = async () =>
  (await LocalAuthentication.authenticateAsync({ promptMessage: 'Open LoveNotes' })).success;

export function AppLock({ children }: { children: React.ReactNode }) {
  const [enabled, setState] = useState<boolean | null>(null);
  const [locked, setLocked] = useState(false);
  const leftAt = useRef(0);
  const { colors } = useTheme();

  const unlock = useCallback(async () => {
    if (!(await canAsk()) || (await ask())) setLocked(false);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('lock').then((saved) => {
      setState(saved === '1');
      if (saved === '1') {
        setLocked(true);
        unlock();
      }
    });
  }, [unlock]);

  useEffect(() => {
    if (!enabled) return;
    ScreenCapture.preventScreenCaptureAsync(); // hides the preview in recent apps
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt.current = Date.now();
      else if (state === 'active' && leftAt.current && Date.now() - leftAt.current > GRACE_MS) {
        leftAt.current = 0;
        setLocked(true);
        unlock();
      }
    });
    return () => {
      subscription.remove();
      ScreenCapture.allowScreenCaptureAsync();
    };
  }, [enabled, unlock]);

  const setEnabled = useCallback(async (on: boolean) => {
    if (on && !(await canAsk())) throw new Error('Set a screen lock or fingerprint on this phone first.');
    // Turning it off needs the same proof as getting in.
    if ((await canAsk()) && !(await ask())) return;
    await AsyncStorage.setItem('lock', on ? '1' : '0');
    setState(on);
  }, []);

  if (enabled === null) return null;
  return (
    <Context.Provider value={{ enabled, setEnabled }}>
      {children}
      {/* On top, so the screen underneath keeps its place. */}
      {locked && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
          <Screen>
            <View style={styles.centre}>
              <Icon name="lock-closed-outline" size={56} color={colors.primary} />
              <Title>Locked</Title>
              <Button label="Unlock" icon="finger-print-outline" onPress={unlock} />
            </View>
          </Screen>
        </View>
      )}
    </Context.Provider>
  );
}

const styles = StyleSheet.create({ centre: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 } });
