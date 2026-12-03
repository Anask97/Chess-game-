/**
 * Shared contracts for the campaign (open world + story) layer.
 * The battle store (src/store/gameStore.ts) only knows about BattleConfig.
 */
import type { CardId, FallenRecord, PieceSymbol, Side } from '../game/types';

export type BattleTheme = 'plains' | 'forest' | 'moor' | 'abbey' | 'snow' | 'throne';

export interface Identity {
  short: string;
  name: string;
  trait: string;
}

/** Everything the battle store needs to stage one battle. */
export interface BattleConfig {
  id: string;
  kind: 'story' | 'skirmish' | 'free';
  title: string;
  subtitle?: string;
  /** Display name of the enemy commander, e.g. "Warlord Grimbold". */
  enemyCommander: string;
  /** Starting position. Must be a legal chess.js FEN with White to move; defaults to the standard start. */
  fen?: string;
  /** Search depth for the Dominion. 1 = green recruits, 3 = the Dread Lord. */
  aiDepth: 1 | 2 | 3;
  aiTimeMs?: number;
  /** Whether the Dominion plays cards (default true). */
  enemyCards?: boolean;
  playerStartGold?: number;
  enemyStartGold?: number;
  /** Extra cards placed in the player's opening hand (hand max still applies). */
  playerExtraCards?: CardId[];
  theme?: BattleTheme;
  /** Opening line for the War Chronicle. */
  intro?: string;
  /** Persistent identities for White pieces, keyed by piece id (`w` + type + start square, e.g. "wng1"). */
  roster?: Record<string, Identity>;
  /** Overworld location or patrol this battle belongs to. */
  sourceId?: string;
  /** Crowns awarded on victory. */
  reward?: number;
}

/** What the campaign receives when a battle ends. */
export interface BattleOutcome {
  config: BattleConfig;
  winner: Side | null;
  reason: string;
  playerFallen: FallenRecord[];
  enemyFallen: FallenRecord[];
  goldEarned: number;
  captures: number;
  cardsPlayed: number;
}

// ---------------------------------------------------------------- world data

export type LocationKind = 'capital' | 'stronghold' | 'village' | 'shrine';
export type LocationStatus = 'locked' | 'available' | 'conquered';

export interface WorldLocation {
  id: string;
  kind: LocationKind;
  name: string;
  /** Ground position on the overworld map: [x, z]. North is -z. */
  pos: [number, number];
  /** Interaction radius. */
  radius: number;
  theme: BattleTheme;
  /** Story chapter (1-based) for strongholds. */
  chapter?: number;
  /** Location ids that must be conquered before this one unlocks. */
  requires?: string[];
  /** Where a beaten host regroups: a safe point [x, z] on the approach, clear of patrols and water. */
  retreat?: [number, number];
  blurb: string;
}

export interface WorldPatrol {
  id: string;
  name: string;
  /** Closed loop of waypoints [x, z] the patrol rides around. */
  path: [number, number][];
  speed: number;
  /** Chapter from which this patrol roams. */
  fromChapter: number;
  strength: 1 | 2 | 3;
}

export interface WorldNpc {
  id: string;
  name: string;
  role: string;
  pos: [number, number];
  /** Dialogue scene id in the story data. */
  dialogueId: string;
  side: 'aurelia' | 'neutral';
}

export interface WorldChest {
  id: string;
  pos: [number, number];
  crowns: number;
  card?: CardId;
}

// ---------------------------------------------------------------- story

export interface DialogueLine {
  speaker: string;
  /** 'aurelia' | 'dominion' | 'neutral' tints the portrait frame. */
  side: 'aurelia' | 'dominion' | 'neutral';
  /** Chess glyph or emoji shown as the portrait. */
  portrait?: string;
  text: string;
}

export interface DialogueScene {
  id: string;
  lines: DialogueLine[];
}

export type UpgradeId = 'warchest' | 'quartermaster' | 'veterans' | 'scouts' | 'chapel';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  /** Cost in crowns for each level (length = max level). */
  costs: number[];
}

export interface MemorialEntry {
  name: string;
  type: PieceSymbol;
  cause: string;
  battle: string;
}

export interface Veteran extends Identity {
  battles: number;
}

export type CampaignScreen = 'title' | 'world' | 'battle' | 'ending';

/** The zustand campaign store (src/campaign/store.ts exports `useCampaign`). */
export interface CampaignState {
  screen: CampaignScreen;
  /** True when a save exists in localStorage. */
  hasSave: boolean;
  chapter: number;
  crowns: number;
  renown: number;
  locations: Record<string, LocationStatus>;
  upgrades: Record<UpgradeId, number>;
  memorial: MemorialEntry[];
  /** Persistent White army, keyed by piece id ("wke1", "wng1", ...). */
  veterans: Record<string, Veteran>;
  hero: { x: number; z: number; heading: number };
  defeatedPatrols: string[];
  openedChests: string[];
  /** Cards found in the world, added to the next battle's opening hand. */
  cardStash: CardId[];
  flags: Record<string, boolean>;
  battlesWon: number;
  battlesLost: number;
  objective: string;
  /** Active dialogue (pauses the overworld). */
  dialogue: { scene: DialogueScene; index: number } | null;
  /** Open overlay panel in the overworld. */
  panel: 'none' | 'shop' | 'memorial' | 'journal' | 'map';
  /** Location the player is being asked to attack (confirmation prompt). */
  prompt: { locationId: string } | null;
  activeBattle: BattleConfig | null;
  /** Result summary shown when returning to the world. */
  lastReport: { won: boolean; title: string; crowns: number; lost: string[] } | null;
  /** Short toast messages shown in the overworld HUD. */
  toasts: { id: number; text: string }[];

  newCampaign: () => void;
  continueCampaign: () => void;
  /** Standard one-off battle with no campaign consequences. */
  quickBattle: () => void;
  toTitle: () => void;
  setHero: (x: number, z: number, heading: number) => void;
  /** Player rode up to a location and pressed interact. */
  interactLocation: (id: string) => void;
  confirmAttack: () => void;
  cancelPrompt: () => void;
  /** Hero collided with a patrol. */
  engagePatrol: (id: string) => void;
  talkTo: (npcId: string) => void;
  openChest: (id: string) => void;
  startDialogue: (sceneId: string, then?: () => void) => void;
  advanceDialogue: () => void;
  setPanel: (p: CampaignState['panel']) => void;
  buyUpgrade: (id: UpgradeId) => void;
  /** Called from the victory screen. Applies the outcome and returns to the world (or the ending). */
  resolveBattle: () => void;
  /** Retry the current battle after a defeat. */
  retryBattle: () => void;
  dismissReport: () => void;
  toast: (text: string) => void;
}
