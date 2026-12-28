import React, { createContext, useContext, useEffect, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const light = {
  dark: false, bg: '#FAF6F0', surface: '#FFFFFF', text: '#2B2024', muted: '#75666B',
  primary: '#8E2C3B', second: '#5E4356', border: '#E6DCD3', danger: '#A8322D', onColor: '#FFFFFF',
};
export type Colors = typeof light;
const dark: Colors = {
  dark: true, bg: '#171214', surface: '#231B1E', text: '#F3EAE4', muted: '#B3A4A8',
  primary: '#B4495A', second: '#7A5A70', border: '#3A2E32', danger: '#E0736C', onColor: '#FFFFFF',
};

export type ThemeMode = 'system' | 'light' | 'dark';
export const SERIF = 'serif';

const Context = createContext<{ colors: Colors; mode: ThemeMode; setMode: (mode: ThemeMode) => void }>({
  colors: light, mode: 'system', setMode: () => {},
});
export const useTheme = () => useContext(Context);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setState] = useState<ThemeMode>('system');
  const scheme = useColorScheme();

  // Also moves system dialogs and the keyboard to the chosen theme.
  const apply = (next: ThemeMode) => {
    setState(next);
    Appearance.setColorScheme(next === 'system' ? null : next);
  };
  useEffect(() => {
    AsyncStorage.getItem('theme').then((saved) => saved && apply(saved as ThemeMode));
  }, []);
  const setMode = (next: ThemeMode) => {
    apply(next);
    AsyncStorage.setItem('theme', next);
  };

  const isDark = mode === 'system' ? scheme === 'dark' : mode === 'dark';
  return <Context.Provider value={{ colors: isDark ? dark : light, mode, setMode }}>{children}</Context.Provider>;
}
