import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput,
  TextInputProps, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { errorMessage } from '../services/errors';

export const COLORS = { primary: '#6366f1', draw: '#8b5cf6', danger: '#ef4444', text: '#333', muted: '#666' };

export function Screen({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior="padding" style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const Title = ({ children }: { children: React.ReactNode }) => (
  <Text accessibilityRole="header" style={styles.title}>{children}</Text>
);

export const Note = ({ children }: { children: React.ReactNode }) => (
  <Text style={styles.note}>{children}</Text>
);

export const Input = (props: TextInputProps) => (
  <TextInput
    style={[styles.input, props.multiline && styles.multiline]}
    accessibilityLabel={props.placeholder}
    placeholderTextColor={COLORS.muted}
    autoCapitalize="none"
    {...props}
  />
);

/** Shows a spinner while the action runs and reports its errors. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } catch (error: any) {
      Alert.alert('Something went wrong', errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

export function confirm(title: string, message: string, action: string, onYes: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onYes },
  ]);
}

export function Button({
  label, onPress, busy, disabled, color = COLORS.primary, link,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  color?: string;
  link?: boolean;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(busy || disabled), busy }}
      style={[styles.button, !link && { backgroundColor: color }, (busy || disabled) && styles.disabled]}
      onPress={onPress}
      disabled={busy || disabled}
    >
      {busy ? (
        <ActivityIndicator color={link ? color : '#fff'} />
      ) : (
        <Text style={[styles.buttonText, link && { color }]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 24, gap: 12, flexGrow: 1 },
  title: { fontSize: 28, fontWeight: 'bold', color: COLORS.text, marginBottom: 8 },
  note: { fontSize: 14, color: COLORS.muted },
  input: {
    backgroundColor: '#f5f5f5', borderColor: '#e0e0e0', borderWidth: 1, borderRadius: 8,
    padding: 16, fontSize: 16, color: COLORS.text,
  },
  multiline: { minHeight: 120, textAlignVertical: 'top' },
  button: { borderRadius: 8, padding: 16, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
