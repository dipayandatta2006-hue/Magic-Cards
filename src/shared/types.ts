export type CardColor = 'BROWN' | 'PINK' | 'ORANGE' | 'BLACK';

export type CardSuiteColor = CardColor | 'GOLD' | 'WILD';

export type CardType =
  | 'NUMBER'
  | 'REVERSE'
  | 'BLOCK'
  | 'DRAW_2'
  | 'GOLD_DRAW_4'
  | 'GOLD_DRAW_6'
  | 'GOLD_DRAW_8'
  | 'GOLD_DRAW_WILD'
  | 'GOLD_SHUFFLE'
  | 'WILD';

export interface Card {
  id: string;
  type: CardType;
  suiteColor: CardSuiteColor;
  color: CardColor | null;
  number: number | null; // 1..15 for NUMBER cards
}

export type GameMode = 'SOLO' | 'TEAM';

export type TurnDirection = 1 | -1; // 1 = clockwise, -1 = counter-clockwise

export type StackTier = 2 | 4 | 6 | 8 | null;

export type AvatarKind = 'EMOJI' | 'INITIALS' | 'IMAGE';

export interface PlayerAvatar {
  kind: AvatarKind;
  value: string; // emoji char, initials color token, or base64 data URL
}

export interface PlayerProfile {
  uid: string; // Unique 8-digit UID (e.g. "48291034")
  displayName: string;
  avatar: PlayerAvatar;
  friends: string[]; // array of friend 8-digit UIDs
  incomingRequests: FriendRequest[];
  outgoingRequests: string[]; // target UIDs
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  avatar: PlayerAvatar;
  online: boolean;
}

export interface FriendRequest {
  fromUid: string;
  fromName: string;
  fromAvatar: PlayerAvatar;
  createdAt: number;
}

export interface RoomInvite {
  id: string;
  roomId: string;
  roomName: string;
  mode: GameMode;
  seatIndex: number;
  fromUid: string;
  fromName: string;
  createdAt: number;
}

export interface SeatSlot {
  seatIndex: number; // 0..maxPlayers-1 (displayed as Seat 1..N)
  teamId: number | null; // 0..teamCount-1 in TEAM mode, null in SOLO
  occupantUid: string | null;
  displayName: string | null;
  avatar: PlayerAvatar | null;
  isBot: boolean;
  ready: boolean;
  connected: boolean;
  micEnabled: boolean;
  speaking: boolean;
}

export interface RoomSummary {
  id: string;
  name: string;
  hostUid: string;
  hostName: string;
  mode: GameMode;
  maxPlayers: number;
  teamCount: number;
  occupiedCount: number;
  status: 'LOBBY' | 'PLAYING' | 'FINISHED';
}

export interface GameLogEntry {
  id: string;
  timestamp: number;
  text: string;
  kind: 'PLAY' | 'DRAW' | 'POWER' | 'MAGIC' | 'PENALTY' | 'SYSTEM' | 'WIN';
  actorUid?: string;
}

export interface GamePlayerState {
  uid: string;
  seatIndex: number;
  teamId: number | null;
  displayName: string;
  avatar: PlayerAvatar;
  isBot: boolean;
  connected: boolean;
  hand: Card[];
  magicPending: boolean;
  calledMagic: boolean;
}

export interface PublicGamePlayerView {
  uid: string;
  seatIndex: number;
  teamId: number | null;
  displayName: string;
  avatar: PlayerAvatar;
  isBot: boolean;
  connected: boolean;
  cardCount: number;
  visibleHand: Card[] | null; // non-null ONLY for self or teammates in TEAM mode
  magicPending: boolean;
  calledMagic: boolean;
  micEnabled: boolean;
  speaking: boolean;
}

export interface ServerGameState {
  roomId: string;
  mode: GameMode;
  teamCount: number;
  drawPile: Card[];
  discardPile: Card[];
  topCard: Card;
  activeColor: CardColor;
  direction: TurnDirection;
  currentTurnSeat: number; // index into players array (sorted by seatIndex)
  drawStack: number;
  stackTier: StackTier;
  players: GamePlayerState[];
  magicPenaltyCandidateUid: string | null;
  winnerUid: string | null;
  winnerTeamId: number | null;
  turnNumber: number;
  logs: GameLogEntry[];
}

export interface ClientGameView {
  roomId: string;
  mode: GameMode;
  teamCount: number;
  drawPileCount: number;
  discardCount: number;
  topCard: Card;
  activeColor: CardColor;
  direction: TurnDirection;
  currentTurnSeat: number;
  drawStack: number;
  stackTier: StackTier;
  players: PublicGamePlayerView[];
  winnerUid: string | null;
  winnerTeamId: number | null;
  turnNumber: number;
  logs: GameLogEntry[];
}

export type MicMode = 'OPEN_ALL' | 'PRIVATE_TEAM';

export interface RoomStateView {
  id: string;
  name: string;
  hostUid: string;
  mode: GameMode;
  maxPlayers: number;
  teamCount: number;
  micMode: MicMode;
  status: 'LOBBY' | 'PLAYING' | 'FINISHED';
  seats: SeatSlot[];
  game: ClientGameView | null;
}

export interface DeckValidationReport {
  valid: boolean;
  totalCards: number;
  numberCardsTotal: number;
  coloredPowerTotal: number;
  goldAndWildTotal: number;
  breakdown: {
    byColor: Record<CardColor, { numbers: number; reverse: number; block: number; draw2: number }>;
    goldDraw4: number;
    goldDraw6: number;
    goldDraw8: number;
    goldDrawWild: number;
    goldShuffle: number;
    standardWild: number;
  };
  errors: string[];
}
