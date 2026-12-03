import type { CardId } from './types';

export type CardKind = 'command' | 'magic';
export type Targeting = 'none' | 'ownPiece' | 'emptySquare' | 'ransom' | 'teleport' | 'rally';

export interface CardDef {
  id: CardId;
  name: string;
  kind: CardKind;
  cost: number;
  text: string;
  flavor: string;
  usesMove: boolean;
  targeting: Targeting;
}

export const CARDS: Record<CardId, CardDef> = {
  ransom: {
    id: 'ransom',
    name: 'Ransom',
    kind: 'command',
    cost: 17,
    text: 'Return one of your fallen to a safe square near your lines.',
    flavor: 'Gold buys back what steel has taken.',
    usesMove: false,
    targeting: 'ransom',
  },
  ambush: {
    id: 'ambush',
    name: 'Ambush',
    kind: 'command',
    cost: 10,
    text: 'Place a sellsword (moves as a pawn) on an empty square in your half. Gone after 2 turns.',
    flavor: 'They were in the tall grass all along.',
    usesMove: false,
    targeting: 'emptySquare',
  },
  fortify: {
    id: 'fortify',
    name: 'Fortify',
    kind: 'command',
    cost: 8,
    text: 'Choose one of your pieces. It cannot be captured on the enemy’s next turn.',
    flavor: 'Raise the shields. Hold the line.',
    usesMove: false,
    targeting: 'ownPiece',
  },
  rally: {
    id: 'rally',
    name: 'Rally',
    kind: 'command',
    cost: 9,
    text: 'One pawn charges up to 2 extra squares forward (no capture). Uses your move.',
    flavor: 'For the banner! For the crown!',
    usesMove: true,
    targeting: 'rally',
  },
  firestorm: {
    id: 'firestorm',
    name: 'Firestorm',
    kind: 'magic',
    cost: 21,
    text: 'Call fire from the heavens upon a random enemy pawn.',
    flavor: 'The sky opened, and it was burning.',
    usesMove: false,
    targeting: 'none',
  },
  freeze: {
    id: 'freeze',
    name: 'Freeze',
    kind: 'magic',
    cost: 26,
    text: 'The enemy loses their next move. Shatters if their king is in check.',
    flavor: 'Winter answers only to the worthy.',
    usesMove: false,
    targeting: 'none',
  },
  summon: {
    id: 'summon',
    name: 'Summon Knight',
    kind: 'magic',
    cost: 23,
    text: 'Conjure a spectral knight on an empty square in your half. Gone after 3 turns.',
    flavor: 'From the old barrows, an oath is answered.',
    usesMove: false,
    targeting: 'emptySquare',
  },
  teleport: {
    id: 'teleport',
    name: 'Teleport',
    kind: 'magic',
    cost: 28,
    text: 'Move any one of your pieces to any empty square. Uses your move.',
    flavor: 'Between one breath and the next.',
    usesMove: true,
    targeting: 'teleport',
  },
  divine: {
    id: 'divine',
    name: 'Divine Shield',
    kind: 'magic',
    cost: 19,
    text: 'Your back-rank pieces cannot be captured on the enemy’s next turn.',
    flavor: 'The old gods still keep the walls.',
    usesMove: false,
    targeting: 'none',
  },
};

/** Deck composition: commands are common, magic is rare. */
export const DECK_LIST: CardId[] = [
  'fortify', 'fortify', 'fortify',
  'ambush', 'ambush', 'ambush',
  'rally', 'rally', 'rally',
  'ransom', 'ransom',
  'firestorm', 'firestorm',
  'summon', 'summon',
  'divine',
  'freeze',
  'teleport',
];

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Economy tuning. Matches see a handful of card plays per side. */
export const BALANCE = {
  startGold: 3,
  surviveGold: 1,
  centerGold: 1, // per center square occupied at end of turn
  captureGold: { p: 2, n: 5, b: 5, r: 8, q: 14, k: 0 } as Record<string, number>,
  tempCaptureGold: 1,
  drawEvery: 3,
  handMax: 3,
  startHand: 1,
  ambushLife: 2,
  summonLife: 3,
};

export const CENTER_SQUARES = ['d4', 'e4', 'd5', 'e5'] as const;
