export interface Profile {
  uid: string;
  email: string;
  displayName: string;
  publicKey: string;
  pairId: string | null;
  activeInvite: string | null;
}

export type CardType = 'text' | 'voice';

export interface Card {
  id: string;
  pairId: string;
  creatorId: string;
  type: CardType;
  isRead: boolean;
  revealed: boolean;
  createdAt: Date;
}

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  KeySetup: undefined;
  Connect: undefined;
  Home: undefined;
  CreateCard: undefined;
  ViewCard: { cardId: string };
  Settings: undefined;
};
