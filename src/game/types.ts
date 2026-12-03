import type { Square, PieceSymbol, Color } from 'chess.js';

export type Side = Color;
export type { Square, PieceSymbol };

export type CardId =
  | 'ransom'
  | 'ambush'
  | 'fortify'
  | 'rally'
  | 'firestorm'
  | 'freeze'
  | 'summon'
  | 'teleport'
  | 'divine';

export interface PieceState {
  id: string;
  type: PieceSymbol;
  color: Side;
  square: Square;
  /** Short name, e.g. "Sir Kael" */
  short: string;
  /** Full display name, e.g. "Sir Kael, the Unbroken" */
  name: string;
  trait: string;
  temp?: { kind: 'ambush' | 'summon'; life: number };
  dying?: boolean;
  /** Spawn animation to play when this value changes. */
  spawn?: 'ransom' | 'summon' | 'ambush' | 'portal';
  spawnKey?: number;
}

export interface FallenRecord {
  id: string;
  short: string;
  name: string;
  type: PieceSymbol;
  color: Side;
  temp: boolean;
  cause: string;
  turn: number;
  piece: PieceState;
}

export interface CardInstance {
  uid: string;
  id: CardId;
}

export interface SideState {
  gold: number;
  goldEarned: number;
  hand: CardInstance[];
  deck: CardId[];
  turnsTaken: number;
  fallen: FallenRecord[];
  cardsPlayed: number;
  captures: number;
}

export interface Shield {
  fortifyId: string | null;
  divine: boolean;
}

export type ChronicleKind =
  | 'opening'
  | 'blood'
  | 'death'
  | 'check'
  | 'card'
  | 'mate'
  | 'event';

export interface ChronicleEntry {
  id: number;
  text: string;
  side: Side | 'n';
  kind: ChronicleKind;
  turn: number;
}

export type FxKind =
  | 'shatter'
  | 'firestorm'
  | 'freezeWave'
  | 'summon'
  | 'ambush'
  | 'portal'
  | 'fortify'
  | 'divine'
  | 'ransom'
  | 'rally'
  | 'vanish'
  | 'dust';

export interface FxEvent {
  id: number;
  kind: FxKind;
  square?: Square;
  from?: Square;
  to?: Square;
  color?: Side;
  pieceType?: PieceSymbol;
  side?: Side;
  fire?: boolean;
}

export type CardAction =
  | { card: 'fortify'; pieceId: string }
  | { card: 'divine' }
  | { card: 'freeze' }
  | { card: 'firestorm' }
  | { card: 'ambush'; square: Square }
  | { card: 'summon'; square: Square }
  | { card: 'ransom'; fallenId: string; square: Square }
  | { card: 'teleport'; pieceId: string; square: Square }
  | { card: 'rally'; pieceId: string; square: Square };

export interface Announcement {
  id: number;
  kind: 'banner' | 'death' | 'card' | 'info';
  text: string;
  sub?: string;
  card?: CardId;
  side?: Side;
}

export interface Floater {
  id: number;
  side: Side;
  amount: number;
  label: string;
}

export interface GameResult {
  winner: Side | null;
  reason: string;
  saga: string;
}
