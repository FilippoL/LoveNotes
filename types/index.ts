export interface Profile {
  uid: string;
  email: string;
  displayName: string;
  publicKey: string;
  pairId: string | null;
  activeInvite: string | null;
}

export type CardType = 'text' | 'voice' | 'photo';

export interface Card {
  id: string;
  pairId: string;
  creatorId: string;
  type: CardType;
  isRead: boolean;
  revealed: boolean;
  createdAt: Date;
  reaction?: string; // sealed; empty text means a heart
}

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  Verify: undefined;
  KeySetup: undefined;
  Connect: undefined;
  Home: undefined;
  CreateCard: undefined;
  ViewCard: { cardId: string };
  History: undefined;
  Settings: undefined;
};
