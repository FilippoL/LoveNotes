import React, { useEffect, useState } from 'react';
import { Heading, IconName, Note, Row, Screen } from '../components/ui';
import { useSession } from '../contexts/Session';
import { MAX_CARDS, watchCards } from '../services/cards';
import type { Card } from '../types';

const KINDS: Record<Card['type'], [IconName, string]> = {
  text: ['document-text-outline', 'Note'],
  voice: ['mic-outline', 'Voice note'],
  photo: ['image-outline', 'Photo note'],
};

export default function HistoryScreen({ navigation }: any) {
  const { link, partner } = useSession();
  const [received, setReceived] = useState<Card[]>([]);
  const [written, setWritten] = useState<Card[]>([]);

  useEffect(() => {
    if (!link) return;
    const stops = [
      watchCards(link.pairId, link.partnerId, setReceived),
      watchCards(link.pairId, link.uid, setWritten),
    ];
    return () => stops.forEach((stop) => stop());
  }, [link]);

  const row = (card: Card, extra: string) => (
    <Row
      key={card.id}
      icon={KINDS[card.type][0]}
      title={`${KINDS[card.type][1]}, ${card.createdAt.toLocaleDateString()}`}
      detail={extra}
      onPress={() => navigation.navigate('ViewCard', { cardId: card.id })}
    />
  );

  const opened = received.filter((card) => card.revealed);
  return (
    <Screen>
      <Heading>From {partner?.displayName || 'your partner'}</Heading>
      {opened.length === 0 && <Note>Notes you draw are kept here.</Note>}
      {opened.map((card) => row(card, card.reaction ? 'You answered' : ''))}
      <Heading>
        Yours ({written.length}/{MAX_CARDS})
      </Heading>
      {written.length === 0 && <Note>You have not written a note yet.</Note>}
      {written.map((card) => row(card, card.reaction ? 'Answered' : card.revealed ? 'Opened' : 'Not opened yet'))}
    </Screen>
  );
}
