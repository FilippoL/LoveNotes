import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput,
  TextInputProps, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { errorMessage } from '../services/errors';
import { SERIF, useTheme } from './theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? colors.text} />;
}

export function Screen({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]} edges={['left', 'right', 'bottom', 'top']}>
      <KeyboardAvoidingView behavior="padding" style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Title({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{children}</Text>;
}

export function Heading({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.heading, { color: colors.text, borderColor: colors.border }]}>
      {children}
    </Text>
  );
}

export function Note({ children, center }: { children: React.ReactNode; center?: boolean }) {
  const { colors } = useTheme();
  return <Text style={[styles.note, { color: colors.muted }, center && styles.center]}>{children}</Text>;
}

export function Input(props: TextInputProps) {
  const { colors } = useTheme();
  return (
    <TextInput
      style={[
        styles.input,
        { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
        props.multiline && styles.multiline,
      ]}
      accessibilityLabel={props.placeholder}
      placeholderTextColor={colors.muted}
      autoCapitalize="none"
      {...props}
    />
  );
}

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
  label, onPress, busy, disabled, icon, variant = 'primary', danger,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  icon?: IconName;
  variant?: 'primary' | 'outline' | 'link';
  danger?: boolean;
}) {
  const { colors } = useTheme();
  const accent = danger ? colors.danger : colors.primary;
  const ink = variant === 'primary' ? colors.onColor : accent;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(busy || disabled), busy }}
      style={[
        styles.button,
        variant === 'primary' && { backgroundColor: accent },
        variant === 'outline' && { borderWidth: 1, borderColor: accent },
        (busy || disabled) && styles.disabled,
      ]}
      onPress={onPress}
      disabled={busy || disabled}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {icon && <Icon name={icon} size={20} color={ink} />}
          <Text style={[styles.buttonText, { color: ink }]}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

/** A large coloured action with a white line icon. */
export function Tile({
  icon, label, detail, color, disabled, onPress,
}: {
  icon: IconName;
  label: string;
  detail?: string;
  color: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.tile, { backgroundColor: color }, disabled && styles.disabled]}
      disabled={disabled}
      onPress={onPress}
    >
      <Icon name={icon} size={44} color={colors.onColor} />
      <View style={styles.tileText}>
        <Text style={[styles.tileLabel, { color: colors.onColor }]}>{label}</Text>
        {!!detail && <Text style={[styles.tileDetail, { color: colors.onColor }]}>{detail}</Text>}
      </View>
    </TouchableOpacity>
  );
}

/** A tappable line in a list. */
export function Row({
  icon, title, detail, onPress,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={onPress}
    >
      <Icon name={icon} color={colors.primary} />
      <View style={styles.screen}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        {!!detail && <Text style={[styles.note, { color: colors.muted }]}>{detail}</Text>}
      </View>
      <Icon name="chevron-forward" size={18} color={colors.muted} />
    </TouchableOpacity>
  );
}

/** Audio bars from 0 to 1; the part before `progress` is filled. */
export function Waveform({ bars, progress = 1 }: { bars: number[]; progress?: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wave} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {bars.map((bar, i) => (
        <View
          key={i}
          style={[
            styles.bar,
            { height: 3 + bar * 53, backgroundColor: i < progress * bars.length ? colors.primary : colors.border },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 24, gap: 14, flexGrow: 1 },
  title: { fontFamily: SERIF, fontSize: 32, marginBottom: 4 },
  heading: { fontFamily: SERIF, fontSize: 20, marginTop: 16, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  note: { fontSize: 14, lineHeight: 20 },
  center: { textAlign: 'center' },
  input: { borderWidth: 1, borderRadius: 10, padding: 16, fontSize: 16 },
  multiline: { minHeight: 130, textAlignVertical: 'top', fontFamily: SERIF, fontSize: 18 },
  button: { flexDirection: 'row', gap: 8, borderRadius: 10, padding: 15, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.45 },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 20, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 28 },
  tileText: { flex: 1, gap: 4 },
  tileLabel: { fontFamily: SERIF, fontSize: 24 },
  tileDetail: { fontSize: 14, opacity: 0.85 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 16 },
  rowTitle: { fontSize: 16 },
  wave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, height: 60 },
  bar: { width: 4, borderRadius: 2 },
});
