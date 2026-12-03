/**
 * The campaign store: the war beyond a single battle. Owns the story state,
 * progression, the save file, and the hand-off to and from the battle store.
 */
import { create } from 'zustand';
import { Chess } from 'chess.js';
import type { CardId, PieceSymbol } from '../game/types';
import type { BattleConfig, CampaignState, DialogueScene, Identity, LocationStatus, MemorialEntry, UpgradeId, Veteran } from './types';
import { useGame } from '../store/gameStore';
import { makeDealer } from '../game/names';
import { BALANCE, CARDS } from '../game/cards';
import { initAudio, play } from '../audio/sound';
import { stopVoices } from '../voice/voice';
import { CHESTS, HERO_START, LOCATIONS, NPCS, PATROLS, WORLD_HALF } from './worldData';
import {
  CHAPTER_BY_LOCATION, COMMAND_CARDS, MAGIC_CARDS, RECRUITS, RECRUIT_TRAITS, SHRINE_CARDS, UPGRADE_BY_ID,
  conqueredCount, getScene, objectiveFor, skirmishBattle, storyBattle,
} from './story';

// ------------------------------------------------------------------ extra state

export interface ReportCasualty {
  name: string;
  type: PieceSymbol;
  cause: string;
  /** 'saved' = carried to the field chapel and back in the ranks. */
  fate: 'fallen' | 'saved';
  replacedBy?: string;
}

export interface ReportDetail {
  kind: 'story' | 'skirmish';
  outcome: 'victory' | 'defeat' | 'draw' | 'retreat';
  reason: string;
  enemy: string;
  renown: number;
  note: string;
  casualties: ReportCasualty[];
  unlocked: string[];
}

/** A veteran who marched from Sunspire on the first day carries `founder`. */
export type Soldier = Veteran & { founder?: boolean };

export interface CampaignStats {
  crownsEarned: number;
  skirmishesWon: number;
  enemySlain: number;
}

/** CampaignState plus a few extras used only by the campaign UI. */
export interface CampaignStore extends CampaignState {
  reportDetail: ReportDetail | null;
  stats: CampaignStats;
  skipDialogue: () => void;
  setFlag: (key: string, value?: boolean) => void;
}

// ------------------------------------------------------------------ helpers

const SAVE_KEY = 'chess-kingdoms-save-v1';
const HOME: [string, PieceSymbol][] = [
  ['a1', 'r'], ['b1', 'n'], ['c1', 'b'], ['d1', 'q'], ['e1', 'k'], ['f1', 'b'], ['g1', 'n'], ['h1', 'r'],
  ['a2', 'p'], ['b2', 'p'], ['c2', 'p'], ['d2', 'p'], ['e2', 'p'], ['f2', 'p'], ['g2', 'p'], ['h2', 'p'],
];
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type Persisted = Pick<
  CampaignStore,
  | 'chapter' | 'crowns' | 'renown' | 'locations' | 'upgrades' | 'memorial' | 'veterans' | 'hero' | 'defeatedPatrols'
  | 'openedChests' | 'cardStash' | 'flags' | 'battlesWon' | 'battlesLost' | 'stats'
>;

function readSave(): Persisted | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as { v?: number } & Partial<Persisted>;
    if (!d || d.v !== 1 || !d.veterans || !d.veterans.wke1 || !d.locations) return null;
    const base = freshProgress();
    return {
      ...base,
      ...d,
      locations: { ...base.locations, ...d.locations },
      upgrades: { ...base.upgrades, ...d.upgrades },
      stats: { ...base.stats, ...d.stats },
      hero: d.hero && Number.isFinite(d.hero.x) && Number.isFinite(d.hero.z) ? d.hero : base.hero,
      veterans: d.veterans,
    };
  } catch {
    return null;
  }
}

function writeSave(s: CampaignStore) {
  try {
    const data: Persisted & { v: number } = {
      v: 1,
      chapter: s.chapter, crowns: s.crowns, renown: s.renown, locations: s.locations, upgrades: s.upgrades, memorial: s.memorial,
      veterans: s.veterans, hero: s.hero, defeatedPatrols: s.defeatedPatrols, openedChests: s.openedChests, cardStash: s.cardStash,
      flags: s.flags, battlesWon: s.battlesWon, battlesLost: s.battlesLost, stats: s.stats,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function startingLocations(): Record<string, LocationStatus> {
  const out: Record<string, LocationStatus> = {};
  for (const l of LOCATIONS) out[l.id] = l.kind !== 'stronghold' || !l.requires?.length ? 'available' : 'locked';
  return out;
}

function freshRoster(): Record<string, Veteran> {
  const deal = makeDealer('w');
  const out: Record<string, Veteran> = {};
  for (const [sq, type] of HOME) {
    const founder: Soldier = { ...deal(type), battles: 0, founder: true };
    out[`w${type}${sq}`] = founder;
  }
  return out;
}

function freshProgress(): Persisted {
  return {
    chapter: 1, crowns: 0, renown: 0, locations: startingLocations(),
    upgrades: { warchest: 0, quartermaster: 0, veterans: 0, scouts: 0, chapel: 0 },
    memorial: [], veterans: {}, hero: { x: HERO_START[0], z: HERO_START[1], heading: Math.PI },
    defeatedPatrols: [], openedChests: [], cardStash: [], flags: {}, battlesWon: 0, battlesLost: 0,
    stats: { crownsEarned: 0, skirmishesWon: 0, enemySlain: 0 },
  };
}

const QUEEN_HEIR_TRAITS: Record<string, string> = {
  'Princess Maelys': 'Took up the fallen Queen’s banner before anyone thought to ask her.',
  'Lady Regent Isaura': 'Kept Sunspire’s accounts for twenty years. Now she keeps its vanguard.',
  'Lady Commander Thea': 'Rose from the Dawn Guard. The crown she fights beside is not hers, and she prefers it so.',
};

/** A new face for the line: never a name already serving or already on the wall. */
function recruit(type: PieceSymbol, veterans: Record<string, Veteran>, memorial: MemorialEntry[]): Identity {
  const used = new Set<string>([...Object.values(veterans).map((v) => v.name), ...memorial.map((m) => m.name)]);
  if (type === 'q') {
    // a fallen Queen is not replaced by another crowned Queen overnight: the King's kin and captains step up, in order
    const next = RECRUITS.q.slice(0, 3).find((raw) => !used.has(raw.split('|')[1]));
    if (next) {
      const [short, name] = next.split('|');
      return { short, name, trait: QUEEN_HEIR_TRAITS[short] ?? pick(RECRUIT_TRAITS) };
    }
  }
  const deal = makeDealer('w');
  for (let i = 0; i < 16; i++) {
    const c = deal(type);
    if (c.short === 'Nameless') break;
    if (!used.has(c.name)) return c;
  }
  const spare = (RECRUITS[type] ?? []).filter((raw) => !used.has(raw.split('|')[1]));
  if (spare.length) {
    const [short, name] = pick(spare).split('|');
    return { short, name, trait: pick(RECRUIT_TRAITS) };
  }
  const n = memorial.length + 1;
  return { short: `Recruit ${n}`, name: `Recruit ${n} of the new levy`, trait: pick(RECRUIT_TRAITS) };
}

/** Roster keys of the White pieces that take the field for a config. */
function participants(config: BattleConfig): string[] {
  try {
    const c = config.fen ? new Chess(config.fen) : new Chess();
    const out: string[] = [];
    for (const row of c.board()) for (const cell of row) if (cell && cell.color === 'w') out.push(`w${cell.type}${cell.square}`);
    return out;
  } catch {
    return HOME.map(([sq, t]) => `w${t}${sq}`);
  }
}

// module-level, non-reactive bookkeeping
let dialogueThen: (() => void) | null = null;
let lastDialogueEnd = 0;
let toastId = 1;
let heroTimer: ReturnType<typeof setTimeout> | null = null;
let patrolGraceUntil = 0;
/** Found cards riding in the active battle's opening hand; spent only if the battle is won. */
let carried: CardId[] = [];
let saveFailed = false;
let saveWarnPending = false;

/** True while Dominion patrols should leave the King alone (just beaten, or only just arrived). */
export const patrolGrace = () => performance.now() < patrolGraceUntil;
/** True while the campaign itself is resetting the battle store. */
let leaving = false;

const initialSave = readSave();

export const useCampaign = create<CampaignStore>((set, get) => {
  const pushToast = (text: string, ms: number) => {
    const id = toastId++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), ms);
  };

  /** Tell the player, once and at a moment they can read it, that this browser will not keep the war. */
  const warnSave = () => {
    if (!saveWarnPending || get().screen !== 'world' || get().dialogue) return;
    saveWarnPending = false;
    pushToast('This browser is blocking saves. Your war will last only until you close this tab.', 9000);
  };

  const persist = () => {
    if (!get().veterans.wke1) return;
    if (writeSave(get())) {
      saveFailed = false;
      if (!get().hasSave) set({ hasSave: true });
      return;
    }
    // the war lives on in memory, so the title can still offer to continue it
    if (!get().hasSave) set({ hasSave: true });
    if (!saveFailed) {
      saveFailed = true;
      saveWarnPending = true;
      queueMicrotask(warnSave);
    }
  };

  /** The finale: shown once the last scene has played, and remembered so a reload cannot skip it. */
  const showEnding = () => {
    stopVoices();
    set((st) => ({
      screen: 'ending', lastReport: null, reportDetail: null, panel: 'none', prompt: null,
      flags: { ...st.flags, ending_seen: true, owed_throne: false },
    }));
    persist();
  };

  /** Play a stronghold's victory scene. It stays owed across a reload until it has been heard out. */
  const victoryScene = (source: string) => {
    get().startDialogue(`victory_${source}`, () => {
      if (source === 'throne') {
        showEnding();
        return;
      }
      if (get().flags[`owed_${source}`]) {
        set((st) => ({ flags: { ...st.flags, [`owed_${source}`]: false } }));
        persist();
      }
    });
  };

  /** After loading: finish any scene a closed tab cut short. */
  const resumeStory = () => {
    const f = get().flags;
    if (f.ended && !f.ending_seen) {
      victoryScene('throne');
      return;
    }
    const owed = LOCATIONS.find((l) => f[`owed_${l.id}`]);
    if (owed) victoryScene(owed.id);
  };

  const fill = (text: string) => {
    const v = get().veterans;
    return text.replaceAll('{king}', v.wke1?.short ?? 'the King').replaceAll('{queen}', v.wqd1?.short ?? 'the Queen');
  };

  const ctx = () => ({ locations: get().locations, flags: get().flags, chapter: get().chapter });

  /** Anything modal is up, or a dialogue only just closed (stops a held key from re-triggering). */
  const occupied = () => {
    const s = get();
    return s.screen !== 'world' || !!s.dialogue || !!s.prompt || s.panel !== 'none' || !!s.lastReport || performance.now() - lastDialogueEnd < 350;
  };

  const resetGame = () => {
    leaving = true;
    try {
      useGame.getState().backToTitle();
    } finally {
      leaving = false;
    }
  };

  const earn = (amount: number) => {
    if (amount <= 0) return;
    set((s) => ({ crowns: s.crowns + amount, stats: { ...s.stats, crownsEarned: s.stats.crownsEarned + amount } }));
  };

  /** Layer the campaign's bonuses over a base config and march. */
  const launch = (base: BattleConfig) => {
    const s = get();
    const vets = Object.values(s.veterans).filter((v) => v.battles >= 2).length;
    // the Quartermaster's cards come first; found cards fill what room is left, and only for a stronghold assault
    const extra: CardId[] = [];
    if (s.upgrades.quartermaster >= 1) extra.push(pick(COMMAND_CARDS));
    if (s.upgrades.quartermaster >= 2) extra.push(pick(MAGIC_CARDS));
    carried = base.kind === 'story' ? s.cardStash.slice(0, Math.max(0, BALANCE.handMax - extra.length)) : [];
    extra.push(...carried);
    const chapterDef = base.kind === 'story' ? CHAPTER_BY_LOCATION[base.sourceId ?? ''] : undefined;
    const roster: Record<string, Identity> = { ...base.roster };
    for (const [id, v] of Object.entries(s.veterans)) roster[id] = { short: v.short, name: v.name, trait: v.battles > 0 ? `${v.trait} Veteran of ${v.battles} ${v.battles === 1 ? 'battle' : 'battles'}.` : v.trait };
    const config: BattleConfig = {
      ...base,
      subtitle: chapterDef ? `Chapter ${conqueredCount(s.locations) + 1} · ${chapterDef.title}` : base.subtitle,
      roster,
      playerStartGold: (base.playerStartGold ?? 3) + 3 * s.upgrades.warchest + s.upgrades.veterans * Math.floor(vets / 4),
      enemyStartGold: Math.max(0, (base.enemyStartGold ?? 3) - (s.upgrades.scouts >= 2 ? 3 : 0)),
      playerExtraCards: extra,
    };
    stopVoices();
    set({ activeBattle: config, screen: 'battle', prompt: null, panel: 'none', dialogue: null, lastReport: null, reportDetail: null });
    persist();
    useGame.getState().startGame(config);
  };

  const unlock = (locations: Record<string, LocationStatus>): { next: Record<string, LocationStatus>; opened: string[] } => {
    const next = { ...locations };
    const opened: string[] = [];
    for (const l of LOCATIONS) {
      if (next[l.id] === 'locked' && (l.requires ?? []).every((r) => next[r] === 'conquered')) {
        next[l.id] = 'available';
        opened.push(l.name);
      }
    }
    return { next, opened };
  };

  /** Apply the result of the active battle and return to the realm. */
  const finish = (forceRetreat: boolean) => {
    const s = get();
    const config = s.activeBattle;
    const g = useGame.getState();
    if (!config || config.kind === 'free') {
      get().toTitle();
      return;
    }
    const decided = !forceRetreat && g.phase === 'over' && !!g.result;
    const winner = decided ? g.result!.winner : 'b';
    const reason = decided ? g.result!.reason : 'Retreat';
    const playerFallen = g.sides.w.fallen.filter((f) => !f.temp);
    const enemyFallen = g.sides.b.fallen.filter((f) => !f.temp);
    const goldEarned = g.sides.w.goldEarned;
    const source = config.sourceId ?? '';
    const chapterDef = config.kind === 'story' ? CHAPTER_BY_LOCATION[source] : undefined;
    resetGame();

    if (winner === 'w') {
      // ---- spoils
      const gain = (config.reward ?? 0) + Math.floor(goldEarned / (config.kind === 'story' ? 4 : 5));
      const renown = chapterDef?.renown ?? 1;
      // ---- the butcher's bill
      const veterans = { ...s.veterans };
      const memorial = [...s.memorial];
      const fell = playerFallen
        .filter((f) => veterans[f.id])
        .sort((a, b) => VALUE[b.id.charAt(1)] - VALUE[a.id.charAt(1)] || veterans[b.id].battles - veterans[a.id].battles);
      let saves = s.upgrades.chapel;
      const fellIds = new Set<string>();
      const casualties: ReportDetail['casualties'] = [];
      for (const f of fell) {
        const vet = veterans[f.id];
        const type = f.id.charAt(1) as PieceSymbol;
        if (saves > 0) {
          saves--;
          casualties.push({ name: vet.name, type, cause: f.cause, fate: 'saved' });
          continue;
        }
        fellIds.add(f.id);
        memorial.push({ name: vet.name, type, cause: f.cause, battle: config.title });
        const fresh = recruit(type, veterans, memorial);
        veterans[f.id] = { ...fresh, battles: 0 };
        casualties.push({ name: vet.name, type, cause: f.cause, fate: 'fallen', replacedBy: fresh.name });
      }
      for (const id of participants(config)) {
        if (veterans[id] && !fellIds.has(id)) veterans[id] = { ...veterans[id], battles: veterans[id].battles + 1 };
      }
      // ---- the map
      let locations = s.locations;
      let opened: string[] = [];
      let defeatedPatrols = s.defeatedPatrols;
      if (config.kind === 'story' && LOCATIONS.some((l) => l.id === source)) {
        const u = unlock({ ...locations, [source]: 'conquered' });
        locations = u.next;
        opened = u.opened;
      } else if (config.kind === 'skirmish' && !defeatedPatrols.includes(source)) {
        defeatedPatrols = [...defeatedPatrols, source];
      }
      const chapter = conqueredCount(locations) + 1;
      const ended = source === 'throne';
      // found cards that rode into this battle are spent now, and only now
      const cardStash = [...s.cardStash];
      for (const c of carried) {
        const i = cardStash.indexOf(c);
        if (i >= 0) cardStash.splice(i, 1);
      }
      carried = [];
      const flags = config.kind === 'story' ? { ...s.flags, [`owed_${source}`]: true, ...(ended ? { ended: true } : {}) } : s.flags;
      set({
        screen: 'world', activeBattle: null, veterans, memorial, locations, defeatedPatrols, chapter, cardStash, flags,
        renown: s.renown + renown,
        battlesWon: s.battlesWon + 1,
        objective: objectiveFor(locations),
        stats: { ...s.stats, skirmishesWon: s.stats.skirmishesWon + (config.kind === 'skirmish' ? 1 : 0), enemySlain: s.stats.enemySlain + enemyFallen.length },
        lastReport: { won: true, title: config.title, crowns: gain, lost: casualties.filter((c) => c.fate === 'fallen').map((c) => c.name) },
        reportDetail: {
          kind: config.kind, outcome: 'victory', reason, enemy: config.enemyCommander, renown, casualties, unlocked: opened,
          note: config.kind === 'story' ? `${config.enemyCommander} is beaten and the banner of Aurelia flies here.` : `The ${config.title} will trouble the road no more.`,
        },
      });
      earn(gain);
      persist();
      if (config.kind === 'story') victoryScene(source);
      return;
    }

    // ---- defeat, draw or retreat: nothing permanent is lost but a little coin and pride
    const outcome: ReportDetail['outcome'] = !decided ? 'retreat' : winner === 'b' ? 'defeat' : 'draw';
    const loss = outcome === 'draw' ? 0 : Math.min(s.crowns, 5);
    let hx = s.hero.x;
    let hz = s.hero.z;
    const loc = LOCATIONS.find((l) => l.id === source);
    carried = [];
    if (loc) {
      hx = loc.retreat ? loc.retreat[0] : loc.pos[0];
      hz = loc.retreat ? loc.retreat[1] : loc.pos[1] + loc.radius + 8;
    } else {
      const dx = HERO_START[0] - hx;
      const dz = HERO_START[1] - hz;
      const d = Math.hypot(dx, dz);
      if (d > 20) {
        hx += (dx / d) * 18;
        hz += (dz / d) * 18;
      } else hz += 12;
    }
    // a beaten host is left alone long enough to ride clear, wherever it fell back to
    patrolGraceUntil = performance.now() + 15000;
    const note =
      outcome === 'draw'
        ? 'Neither host could break the other. The field is left to the crows, and the stronghold still stands.'
        : outcome === 'retreat'
          ? 'You sounded the retreat before the day was decided. The host is intact, and the enemy still holds the ground.'
          : chapterDef
            ? fill(chapterDef.defeat)
            : `The ${config.title} hold the road for now. Your soldiers regroup, bruised but whole.`;
    set({
      screen: 'world', activeBattle: null,
      crowns: s.crowns - loss,
      battlesLost: s.battlesLost + 1,
      hero: { x: clamp(hx, -WORLD_HALF, WORLD_HALF), z: clamp(hz, -WORLD_HALF, WORLD_HALF), heading: 0 },
      lastReport: { won: false, title: config.title, crowns: -loss, lost: [] },
      reportDetail: { kind: config.kind, outcome, reason, enemy: config.enemyCommander, renown: 0, casualties: [], unlocked: [], note },
    });
    persist();
  };

  const store: CampaignStore = {
    screen: 'title',
    hasSave: initialSave !== null,
    ...freshProgress(),
    objective: objectiveFor(startingLocations()),
    dialogue: null,
    panel: 'none',
    prompt: null,
    activeBattle: null,
    lastReport: null,
    reportDetail: null,
    toasts: [],

    newCampaign: () => {
      initAudio();
      resetGame();
      const p = freshProgress();
      set({
        ...p, veterans: freshRoster(), screen: 'world', objective: objectiveFor(p.locations),
        dialogue: null, panel: 'none', prompt: null, activeBattle: null, lastReport: null, reportDetail: null, toasts: [],
      });
      dialogueThen = null;
      carried = [];
      persist();
      get().startDialogue('prologue');
    },

    continueCampaign: () => {
      const save = readSave();
      // with storage blocked there is no file to read, but the war may still be in memory
      const memory = !save && !!get().veterans.wke1;
      if (!save && !memory) {
        get().newCampaign();
        return;
      }
      initAudio();
      resetGame();
      dialogueThen = null;
      carried = [];
      set({
        ...(save ?? {}), screen: 'world', objective: objectiveFor((save ?? get()).locations),
        dialogue: null, panel: 'none', prompt: null, activeBattle: null, lastReport: null, reportDetail: null, toasts: [],
      });
      patrolGraceUntil = performance.now() + 6000;
      if (saveFailed) {
        saveWarnPending = true;
        queueMicrotask(warnSave);
      }
      resumeStory();
    },

    quickBattle: () => {
      const config: BattleConfig = { id: 'free', kind: 'free', title: 'To War!', enemyCommander: 'The Dread Lord', aiDepth: 3 };
      set({ screen: 'battle', activeBattle: config, dialogue: null, panel: 'none', prompt: null });
      useGame.getState().startGame(config);
    },

    toTitle: () => {
      if (heroTimer) {
        clearTimeout(heroTimer);
        heroTimer = null;
      }
      if (get().screen === 'world' || get().screen === 'ending') persist();
      stopVoices();
      dialogueThen = null;
      resetGame();
      set({ screen: 'title', dialogue: null, panel: 'none', prompt: null, activeBattle: null, lastReport: null, reportDetail: null, hasSave: readSave() !== null || !!get().veterans.wke1 });
    },

    setHero: (x, z, heading) => {
      set({ hero: { x, z, heading } });
      if (!heroTimer) {
        heroTimer = setTimeout(() => {
          heroTimer = null;
          if (get().screen === 'world') persist();
        }, 2500);
      }
    },

    interactLocation: (id) => {
      if (occupied()) return;
      const s = get();
      const loc = LOCATIONS.find((l) => l.id === id);
      if (!loc) return;
      if (loc.kind === 'capital') {
        play('select');
        set({ panel: 'shop' });
        return;
      }
      if (loc.kind === 'stronghold') {
        const status = s.locations[id];
        if (status === 'conquered') {
          get().toast(`${loc.name} flies the golden banner. The garrison salutes you.`);
        } else if (status === 'available') {
          play('select');
          set({ prompt: { locationId: id } });
        } else {
          const need = (loc.requires ?? []).filter((r) => s.locations[r] !== 'conquered').map((r) => LOCATIONS.find((l) => l.id === r)?.name ?? r);
          get().toast(`The road to ${loc.name} is barred. ${need.join(' and ')} must fall first.`);
        }
        return;
      }
      if (loc.kind === 'village') {
        const ended = !!s.flags.ended;
        const key = `gift_${id}_${s.chapter}`;
        if (!ended && s.flags[key]) {
          get().toast(`${loc.name} has given what it can for now. Take another stronghold and the purse will fill again.`);
          return;
        }
        get().startDialogue(`village_${id}`, () => {
          if (ended) return;
          const gift = 8 + 4 * get().chapter;
          set((st) => ({ flags: { ...st.flags, [key]: true, [`met_${id}`]: true } }));
          earn(gift);
          play('coin');
          get().toast(`${loc.name} gives ${gift} crowns to the war.`);
          persist();
        });
        return;
      }
      if (loc.kind === 'shrine') {
        const key = `shrine_${s.chapter}`;
        if (s.flags[key]) {
          get().toast('The shrine is quiet. Its blessing returns when the next stronghold falls.');
          return;
        }
        get().startDialogue('shrine_blessing', () => {
          const card = pick(SHRINE_CARDS);
          set((st) => ({ flags: { ...st.flags, [key]: true }, cardStash: [...st.cardStash, card] }));
          play('magic');
          get().toast(`The Dawn grants you ${CARDS[card].name}. It will be in your opening hand when you next storm a stronghold.`);
          persist();
        });
      }
    },

    confirmAttack: () => {
      const s = get();
      const id = s.prompt?.locationId;
      if (!id || s.locations[id] !== 'available') {
        set({ prompt: null });
        return;
      }
      const base = storyBattle(id);
      set({ prompt: null });
      if (!base) return;
      get().startDialogue(`intro_${id}`, () => launch(base));
    },

    cancelPrompt: () => set({ prompt: null }),

    engagePatrol: (id) => {
      if (occupied() || performance.now() < patrolGraceUntil) return;
      const s = get();
      const p = PATROLS.find((x) => x.id === id);
      if (!p || s.defeatedPatrols.includes(id) || p.fromChapter > s.chapter) return;
      const base = skirmishBattle(id);
      if (!base) return;
      get().startDialogue(`patrol_${id}`, () => launch(base));
    },

    talkTo: (npcId) => {
      if (occupied()) return;
      const npc = NPCS.find((n) => n.id === npcId);
      if (!npc) return;
      get().startDialogue(npc.dialogueId, () => {
        if (!get().flags[`talked_${npcId}`]) {
          set((st) => ({ flags: { ...st.flags, [`talked_${npcId}`]: true } }));
          persist();
        }
      });
    },

    openChest: (id) => {
      const s = get();
      const chest = CHESTS.find((c) => c.id === id);
      if (!chest || s.openedChests.includes(id)) return;
      set({ openedChests: [...s.openedChests, id], cardStash: chest.card ? [...s.cardStash, chest.card] : s.cardStash });
      earn(chest.crowns);
      play('coin');
      get().toast(chest.card ? `A hidden cache: ${chest.crowns} crowns and the card ${CARDS[chest.card].name}, kept for your next stronghold.` : `A hidden cache: ${chest.crowns} crowns.`);
      persist();
    },

    startDialogue: (sceneId, then) => {
      if (get().dialogue) return;
      const scene = getScene(sceneId, ctx());
      if (!scene || !scene.lines.length) {
        then?.();
        return;
      }
      const filled: DialogueScene = { id: scene.id, lines: scene.lines.map((l) => ({ ...l, speaker: fill(l.speaker), text: fill(l.text) })) };
      dialogueThen = then ?? null;
      set({ dialogue: { scene: filled, index: 0 }, prompt: null });
    },

    advanceDialogue: () => {
      const d = get().dialogue;
      if (!d) return;
      if (d.index + 1 < d.scene.lines.length) {
        set({ dialogue: { scene: d.scene, index: d.index + 1 } });
        return;
      }
      get().skipDialogue();
    },

    skipDialogue: () => {
      if (!get().dialogue) return;
      const then = dialogueThen;
      dialogueThen = null;
      lastDialogueEnd = performance.now();
      stopVoices();
      set({ dialogue: null });
      then?.();
      warnSave();
    },

    setPanel: (p) => {
      if (get().screen !== 'world') return;
      set({ panel: p });
    },

    buyUpgrade: (id: UpgradeId) => {
      const s = get();
      const def = UPGRADE_BY_ID[id];
      const level = s.upgrades[id] ?? 0;
      if (!def || level >= def.costs.length) return;
      const cost = def.costs[level];
      if (s.crowns < cost) {
        play('deny');
        get().toast(`${def.name} costs ${cost} crowns. The treasury holds ${s.crowns}.`);
        return;
      }
      set({ crowns: s.crowns - cost, upgrades: { ...s.upgrades, [id]: level + 1 } });
      play('coin');
      get().toast(`${def.name} raised to level ${level + 1}.`);
      persist();
    },

    resolveBattle: () => finish(false),

    retryBattle: () => {
      const s = get();
      const config = s.activeBattle;
      if (!config) return;
      const g = useGame.getState();
      if (config.kind !== 'free' && g.phase === 'over' && g.result && g.result.winner !== 'w') {
        set({ battlesLost: s.battlesLost + 1 });
        persist();
      }
      useGame.getState().startGame(config);
    },

    dismissReport: () => {
      const r = get().lastReport;
      if (r && !r.won) patrolGraceUntil = performance.now() + 12000;
      set({ lastReport: null, reportDetail: null });
    },

    toast: (text) => pushToast(text, 3600),

    setFlag: (key, value = true) => {
      if (get().flags[key] === value) return;
      set((s) => ({ flags: { ...s.flags, [key]: value } }));
      persist();
    },
  };
  return store;
});

/**
 * The battle HUD has its own menu ("Retreat to Title", "New War") that talks to
 * the battle store directly. Keep the campaign consistent when it is used.
 */
useGame.subscribe((g, prev) => {
  if (leaving) return;
  const c = useCampaign.getState();
  if (c.screen !== 'battle') return;
  if (g.phase === 'title' && prev.phase !== 'title') {
    queueMicrotask(() => {
      const now = useCampaign.getState();
      if (now.screen !== 'battle') return;
      if (now.activeBattle && now.activeBattle.kind !== 'free') now.resolveBattle();
      else now.toTitle();
    });
  } else if (g.phase === 'playing' && g.battle === null && prev.battle !== null) {
    const cfg = c.activeBattle;
    if (cfg) queueMicrotask(() => useGame.getState().startGame(cfg));
  }
});
