export interface Card {
  suit: 'hearts' | 'diamonds' | 'clubs' | 'spades';
  rank: '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
  value: number; // 2 to 14
}

export interface UserProfile {
  id: string;
  username: string;
  isGuest: boolean;
  coins: number;
  loanAmount: number; // Currently borrowed coins from loan system
  lastSpinTime: string | null; // ISO string of last spin wheel
}

export interface PokerPlayer {
  id: string; // User id or socket id
  username: string;
  position: number; // Angle/seat index around standard poker table (0 to 7)
  coins: number;
  currentBet: number;
  isFolded: boolean;
  isAllIn: boolean;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  isOnline: boolean;
  hasActed: boolean; // Acts as turn completion flag in current betting round
  cards: Card[]; // Only sent to owner, on shutdown revealed
}

export type GameStage = 'lobby' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export interface PokerRoomState {
  roomCode: string;
  hostId: string;
  gameStage: GameStage;
  players: PokerPlayer[];
  communityCards: Card[];
  pot: number;
  currentBet: number;
  activePlayerIndex: number; // Index in players list
  dealerIndex: number;
  smallBlindAmount: number;
  bigBlindAmount: number;
  turnTimer: {
    duration: number; // default 30
    timeLeft: number;
  } | null;
  logs: string[];
  winnerResult?: {
    winners: string[]; // List of usernames
    winningHandDescription: string;
    showdownCards: Record<string, Card[]>; // Username -> cards revealed
  } | null;
}
