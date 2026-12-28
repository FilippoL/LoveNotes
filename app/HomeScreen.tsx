import React, { useCallback, useEffect, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Button, confirm, Note, Row, Screen, Tile, Title, useAction } from '../components/ui';
import { useTheme } from '../components/theme';
import { useSession } from '../contexts/Session';
import * as cards from '../services/cards';
import { errorMessage } from '../services/errors';
import { markSeen, scheduleDrawReady, startAlerts } from '../services/notify';
import { breakup } from '../services/partner';
import { COOLDOWN_MS } from '../services/timing';
import type { Card } from '../types';

export default function HomeScreen({ navigation }: any) {
  const { phase, profile, partner, link, keyMismatch } = useSession();
  const { colors } = useTheme();
  const [theirs, setTheirs] = useState<Card[]>([]);
  const [readyAt, setReadyAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const { busy, run } = useAction();

  useEffect(() => {
    startAlerts().catch(() => {}); // alerts are a bonus, never a blocker
  }, []);

  useEffect(() => {
    if (!link) return;
    let newest: number | null = null;
    // Only what is on screen counts as seen; a listener also runs in the background.
    const mark = () => {
      if (newest !== null && AppState.currentState === 'active') markSeen(link.pairId, newest);
    };
    const stop = cards.watchCards(link.pairId, link.partnerId, (next, fromCache) => {
      setTheirs(next);
      if (fromCache) return;
      newest = next[0]?.createdAt.getTime() ?? 0;
      mark();
    });
    const state = AppState.addEventListener('change', mark);
    return () => {
      stop();
      state.remove();
    };
  }, [link]);

  const load = useCallback(() => {
    if (!link) return;
    cards
      .cooldownRemaining(link.uid)
      .then((remaining) => {
        setNow(Date.now());
        setReadyAt(Date.now() + remaining);
      })
      .catch((error) => Alert.alert('Could not load', errorMessage(error)));
  }, [link]);
  useFocusEffect(load);

  const waiting = Math.max(0, Math.ceil((readyAt - now) / 1000));
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting > 0]);

  const unread = theirs.filter((card) => !card.isRead).length;
  // No alert when there would be nothing to draw.
  useEffect(() => {
    scheduleDrawReady(unread ? readyAt - Date.now() : 0).catch(() => {});
  }, [readyAt, unread > 0]);

  const settings = <Button variant="link" label="Settings" icon="settings-outline" onPress={() => navigation.navigate('Settings')} />;

  if (phase === 'ending') {
    return (
      <Screen>
        <Title>Breakup not finished</Title>
        <Note>The connection is closing. Finish removing the shared notes.</Note>
        <Button label="Finish" danger busy={busy} onPress={() => run(() => breakup(profile!.pairId!))} />
        {settings}
      </Screen>
    );
  }

  if (keyMismatch) {
    return (
      <Screen>
        <Title>Your partner's key changed</Title>
        <Note>
          Notes cannot be trusted. Talk to your partner first. If neither of you expected this,
          disconnect and pair again.
        </Note>
        <Button
          label="Disconnect"
          danger
          busy={busy}
          onPress={() =>
            confirm('Disconnect?', 'All shared notes are permanently deleted.', 'Disconnect', () =>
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
      if (id) {
        // Now, not when Home is next seen: the app may be closed after reading.
        scheduleDrawReady(unread > 1 ? COOLDOWN_MS : 0).catch(() => {});
        navigation.navigate('ViewCard', { cardId: id });
      }
      else Alert.alert('Nothing yet', 'There is no new note from your partner.');
    });

  const detail = waiting
    ? `Again in ${Math.floor(waiting / 60)}m ${waiting % 60}s`
    : unread ? `${unread} waiting for you` : 'No new notes';

  return (
    <Screen>
      <Title>Hello, {profile?.displayName || profile?.email.split('@')[0]}</Title>
      <Note>Connected with {partner?.displayName || partner?.email}</Note>
      <Tile icon="create-outline" label="Write a note" color={colors.primary} onPress={() => navigation.navigate('CreateCard')} />
      <Tile
        icon="mail-open-outline"
        label="Draw a note"
        detail={detail}
        color={colors.second}
        disabled={busy || waiting > 0 || !unread}
        onPress={draw}
      />
      <Row icon="time-outline" title="History" detail="Notes received and written" onPress={() => navigation.navigate('History')} />
      {settings}
    </Screen>
  );
}
