/**
 * Geography of the realm. The map spans x,z in [-110, 110]; north is -z.
 * Aurelia holds the south, the Obsidian Dominion the north.
 */
import type { WorldChest, WorldLocation, WorldNpc, WorldPatrol } from './types';

export const WORLD_SIZE = 220;
export const WORLD_HALF = 104; // hero is clamped inside this

export const HERO_START: [number, number] = [0, 62];

export const LOCATIONS: WorldLocation[] = [
  { id: 'aurelia', kind: 'capital', name: 'Sunspire, Capital of Aurelia', pos: [0, 86], radius: 9, theme: 'plains',
    blurb: 'Your golden capital. Recruit, resupply and honour the fallen.' },
  { id: 'thornfield', kind: 'stronghold', name: 'Thornfield Crossing', pos: [-18, 46], radius: 8, theme: 'plains', chapter: 1, retreat: [-10, 57],
    blurb: 'A Dominion raiding camp squats on the border bridge.' },
  { id: 'blackwood', kind: 'stronghold', name: 'Blackwood Fort', pos: [-62, 12], radius: 8, theme: 'forest', chapter: 2, requires: ['thornfield'], retreat: [-46, 2],
    blurb: 'A palisade fort hidden in the old forest.' },
  { id: 'ironmoor', kind: 'stronghold', name: 'Ironmoor Mines', pos: [52, 16], radius: 8, theme: 'moor', chapter: 3, requires: ['thornfield'], retreat: [54, 25.5],
    blurb: 'The Dominion forges its iron here, day and night.' },
  { id: 'abbey', kind: 'stronghold', name: 'The Ashen Abbey', pos: [66, -34], radius: 8, theme: 'abbey', chapter: 4, requires: ['ironmoor'], retreat: [66, -20],
    blurb: 'A burned abbey where dark prelates chant.' },
  { id: 'frostgate', kind: 'stronghold', name: 'Frostgate Keep', pos: [-56, -46], radius: 8, theme: 'snow', chapter: 5, requires: ['blackwood'], retreat: [-56, -30],
    blurb: 'The Pale Empress guards the mountain pass.' },
  { id: 'throne', kind: 'stronghold', name: 'The Black Throne', pos: [0, -84], radius: 10, theme: 'throne', chapter: 6, requires: ['abbey', 'frostgate'], retreat: [22, -83],
    blurb: 'The Dread Lord waits at the heart of the Dominion.' },
  { id: 'millbrook', kind: 'village', name: 'Millbrook', pos: [30, 58], radius: 7, theme: 'plains',
    blurb: 'A farming village loyal to the crown.' },
  { id: 'hollowmere', kind: 'village', name: 'Hollowmere', pos: [-30, -8], radius: 7, theme: 'forest',
    blurb: 'A fishing hamlet on the misty lake.' },
  { id: 'shrine', kind: 'shrine', name: 'Shrine of the Dawn', pos: [16, 4], radius: 6, theme: 'plains',
    blurb: 'An ancient shrine. Its blessing grants a card once per chapter.' },
];

/** Roads as polylines between places; purely visual plus a small speed bonus. */
export const ROADS: [number, number][][] = [
  [[0, 86], [0, 70], [-10, 56], [-18, 46]],
  [[0, 70], [16, 62], [30, 58]],
  [[-18, 46], [-30, 30], [-48, 20], [-62, 12]],
  [[-18, 46], [0, 30], [16, 4], [34, 10], [52, 16]],
  [[52, 16], [62, -6], [66, -34]],
  [[-62, 12], [-44, 0], [-30, -8], [-44, -28], [-56, -46]],
  [[66, -34], [40, -58], [14, -72], [0, -84]],
  [[-56, -46], [-34, -64], [-12, -76], [0, -84]],
];

/** The river runs west to east; bridges sit where roads cross it. */
export const RIVER: [number, number][] = [
  [-110, 38], [-70, 34], [-40, 38], [-14, 36], [10, 30], [40, 34], [72, 28], [110, 32],
];

export const PATROLS: WorldPatrol[] = [
  { id: 'p_border', name: 'Border Raiders', path: [[8, 40], [28, 36], [34, 22], [12, 24]], speed: 3.2, fromChapter: 1, strength: 1 },
  { id: 'p_wood', name: 'Blackwood Stalkers', path: [[-40, 24], [-52, 34], [-70, 28], [-58, 18]], speed: 3.4, fromChapter: 2, strength: 1 },
  { id: 'p_moor', name: 'Ironmoor Outriders', path: [[36, 0], [56, -4], [70, 8], [48, 4]], speed: 3.6, fromChapter: 2, strength: 2 },
  { id: 'p_lake', name: 'Lake Reavers', path: [[-20, -20], [-8, -30], [-24, -40], [-38, -26]], speed: 3.6, fromChapter: 3, strength: 2 },
  { id: 'p_ash', name: 'Ashen Zealots', path: [[40, -40], [50, -54], [30, -60], [24, -44]], speed: 3.8, fromChapter: 4, strength: 3 },
  { id: 'p_north', name: 'Throne Guard', path: [[-20, -66], [0, -62], [20, -66], [0, -70]], speed: 4, fromChapter: 5, strength: 3 },
];

export const NPCS: WorldNpc[] = [
  { id: 'marshal', name: 'Marshal Brannoch', role: 'Marshal of the Host', pos: [5, 76], dialogueId: 'npc_marshal', side: 'aurelia' },
  { id: 'chronicler', name: 'Sister Wren', role: 'Royal Chronicler', pos: [-6, 80], dialogueId: 'npc_chronicler', side: 'aurelia' },
  { id: 'miller', name: 'Old Tobin', role: 'Miller of Millbrook', pos: [33, 54], dialogueId: 'npc_miller', side: 'neutral' },
  { id: 'fisher', name: 'Maera', role: 'Fisherwoman of Hollowmere', pos: [-27, -5], dialogueId: 'npc_fisher', side: 'neutral' },
  { id: 'hermit', name: 'The Dawn Hermit', role: 'Keeper of the Shrine', pos: [19, 7], dialogueId: 'npc_hermit', side: 'neutral' },
  { id: 'deserter', name: 'Varr', role: 'Dominion Deserter', pos: [24, -22], dialogueId: 'npc_deserter', side: 'neutral' },
];

export const CHESTS: WorldChest[] = [
  { id: 'c1', pos: [-36, 62], crowns: 15 },
  { id: 'c2', pos: [44, 40], crowns: 20, card: 'fortify' },
  { id: 'c3', pos: [-80, 30], crowns: 30, card: 'ambush' },
  { id: 'c4', pos: [80, 0], crowns: 30 },
  { id: 'c5', pos: [-10, -44], crowns: 40, card: 'divine' },
  { id: 'c6', pos: [84, -60], crowns: 50, card: 'firestorm' },
  { id: 'c7', pos: [-84, -70], crowns: 50, card: 'summon' },
  { id: 'c8', pos: [34, -84], crowns: 60, card: 'freeze' },
];
