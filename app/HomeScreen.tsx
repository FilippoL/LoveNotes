import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Image, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, COLORS, confirm, Note, Screen, Title, useAction } from '../components/ui';
import { useSession } from '../contexts/Session';
import * as cards from '../services/cards';
import { breakup } from '../services/partner';
import type { Card } from '../types';

export default function HomeScreen({ navigation }: any) {
  const { phase, profile, partner, link, keyMismatch } = useSession();
  const [recent, setRecent] = useState<Card[]>([]);
  const [hasCards, setHasCards] = useState(true);
  const [readyAt, setReadyAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const { busy, run } = useAction();

  const load = useCallback(() => {
    if (!link) return;
    Promise.all([cards.partnerCards(link), cards.cooldownRemaining(link.uid)])
      .then(([theirs, remaining]) => {
        setRecent(theirs.filter((card) => card.revealed).slice(0, 5));
        setHasCards(theirs.length > 0);
        setNow(Date.now());
        setReadyAt(Date.now() + remaining);
      })
      .catch((error) => Alert.alert('Could not load', error.message));
  }, [link]);
  useFocusEffect(load);

  const waiting = Math.max(0, Math.ceil((readyAt - now) / 1000));
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting > 0]);

  const settings = <Button link label="Settings" onPress={() => navigation.navigate('Settings')} />;

  if (phase === 'ending') {
    return (
      <Screen>
        <Title>Breakup not finished</Title>
        <Note>The connection is closing. Finish removing the shared cards.</Note>
        <Button label="Finish" color={COLORS.danger} busy={busy} onPress={() => run(() => breakup(profile!.pairId!))} />
        {settings}
      </Screen>
    );
  }

  if (keyMismatch) {
    return (
      <Screen>
        <Title>Your partner's key changed</Title>
        <Note>
          Cards cannot be trusted. Talk to your partner first. If neither of you expected this,
          disconnect and pair again.
        </Note>
        <Button
          label="Disconnect"
          color={COLORS.danger}
          busy={busy}
          onPress={() =>
            confirm('Disconnect?', 'All shared cards are permanently deleted.', 'Disconnect', () =>
              run(() => breakup(profile!.pairId!)),
            )
          }
        />
        {settings}
      </Screen>
    );
  }

  const draw = () =>
    run(async () => {
      const id = await cards.drawCard(link!);
      if (id) navigation.navigate('ViewCard', { cardId: id });
      else Alert.alert('No cards yet', 'Your partner has not written one.');
      load();
    });

  const blocked = busy || waiting > 0 || !hasCards;

  return (
    <Screen>
      <Title>Hello, {profile?.displayName || profile?.email.split('@')[0]}</Title>
      <Note>Connected with {partner?.displayName || partner?.email}</Note>

      <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={() => navigation.navigate('CreateCard')}>
        <Image source={require('../assets/icons/writecard.png')} style={styles.icon} resizeMode="contain" />
        <Text style={styles.actionText}>Write a note</Text>
      </TouchableOpacity>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ disabled: blocked }}
        style={[styles.action, styles.draw, blocked && styles.disabled]}
        disabled={blocked}
        onPress={draw}
      >
        <Image source={require('../assets/icons/pickcard.png')} style={styles.icon} resizeMode="contain" />
        <Text style={styles.actionText}>Draw a note</Text>
        {waiting > 0 && (
          <Text style={styles.wait}>{Math.floor(waiting / 60)}m {waiting % 60}s</Text>
        )}
      </TouchableOpacity>

      {recent.map((card) => (
        <Button
          link
          key={card.id}
          label={`${card.type === 'voice' ? 'Voice note' : 'Note'} from ${card.createdAt.toLocaleDateString()}`}
          onPress={() => navigation.navigate('ViewCard', { cardId: card.id })}
        />
      ))}
      {settings}
    </Screen>
  );
}

const styles = StyleSheet.create({
  action: { backgroundColor: COLORS.primary, borderRadius: 24, padding: 24, alignItems: 'center' },
  draw: { backgroundColor: COLORS.draw },
  disabled: { opacity: 0.5 },
  icon: { width: 120, height: 120, tintColor: '#fff' },
  actionText: { color: '#fff', fontSize: 24, fontWeight: '700' },
  wait: { color: '#fff', marginTop: 4 },
});
