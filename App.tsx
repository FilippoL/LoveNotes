// Must come first: TweetNaCl looks for a random source when it is imported.
import 'react-native-get-random-values';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Appearance, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Button, Note, Screen } from './components/ui';
import ConnectScreen from './app/ConnectScreen';
import CreateCardScreen from './app/CreateCardScreen';
import HomeScreen from './app/HomeScreen';
import KeySetupScreen from './app/KeySetupScreen';
import LoginScreen from './app/LoginScreen';
import RegisterScreen from './app/RegisterScreen';
import SettingsScreen from './app/SettingsScreen';
import ViewCardScreen from './app/ViewCardScreen';
import { SessionProvider, useSession } from './contexts/Session';
import { logOut } from './services/account';
import { findUpdate } from './services/release';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const hidden = { headerShown: false };

// The screens are white, so system dialogs and suggestions must not follow the phone's dark mode.
Appearance.setColorScheme('light');

function Loading() {
  const [slow, setSlow] = useState(false);
  const { user } = useSession();
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Screen>
      <ActivityIndicator style={{ flex: 1 }} size="large" color="#6366f1" />
      {slow && <Note>Still loading. Check your internet connection.</Note>}
      {slow && user && <Button link label="Log out" onPress={() => logOut()} />}
    </Screen>
  );
}

function Navigator() {
  const { phase } = useSession();
  if (phase === 'loading') return <Loading />;

  // Which screens exist follows from the session, so nothing navigates by hand.
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'Back' }}>
      {phase === 'signedOut' ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={hidden} />
          <Stack.Screen name="Register" component={RegisterScreen} options={hidden} />
        </>
      ) : phase === 'needsSetup' || phase === 'needsKey' ? (
        <Stack.Screen name="KeySetup" component={KeySetupScreen} options={hidden} />
      ) : (
        <>
          {phase === 'unpaired' ? (
            <Stack.Screen name="Connect" component={ConnectScreen} options={hidden} />
          ) : (
            <>
              <Stack.Screen name="Home" component={HomeScreen} options={hidden} />
              <Stack.Screen name="CreateCard" component={CreateCardScreen} options={{ title: 'New note' }} />
              <Stack.Screen name="ViewCard" component={ViewCardScreen} options={{ title: 'Note' }} />
            </>
          )}
          <Stack.Screen name="Settings" component={SettingsScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  useEffect(() => {
    findUpdate().then((url) => {
      if (url) {
        Alert.alert('Update available', 'A new version of LoveNotes is ready.', [
          { text: 'Later', style: 'cancel' },
          { text: 'Download', onPress: () => Linking.openURL(url) },
        ]);
      }
    });
  }, []);

  return (
    <SessionProvider>
      <NavigationContainer>
        <Navigator />
        <StatusBar style="dark" />
      </NavigationContainer>
    </SessionProvider>
  );
}
