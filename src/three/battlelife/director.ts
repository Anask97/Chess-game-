/**
 * The bark director: listens to battle events and decides who says what,
 * when, and how loudly. Owns the speech-bubble store.
 */
import { create } from 'zustand';
import { onGameEvent, type GameEvent } from '../../game/events';
import { squareWorld } from '../../game/rules';
import type { PieceState, PieceSymbol, Side } from '../../game/types';
import { useGame } from '../../store/gameStore';
import { shout, speak, stopVoices, warmVoices, type VoiceRole } from '../../voice/voice';
import * as B from './barks';

export interface Bubble {
  id: number;
  pieceId: string | null;
  type: PieceSymbol;
  x: number;
  z: number;
  side: Side;
  speaker: string;
  text: string;
  loud: boolean;
}
export interface TickerLine {
  id: number;
  side: Side;
  speaker: string;
  text: string;
}

interface BarkState {
  bubbles: Bubble[];
  ticker: TickerLine[];
}
export const useBarks = create<BarkState>(() => ({ bubbles: [], ticker: [] }));

const ROLE_W: Record<PieceSymbol, VoiceRole> = { p: 'soldier', n: 'knight', b: 'priest', r: 'castellan', q: 'queen', k: 'king' };
const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');
const roleOf = (p: PieceState): VoiceRole => (p.color === 'b' ? 'dominion' : ROLE_W[p.type]);

let seq = 1;
let lastAt = 0;
let lastText = '';
let lowWarned: Record<Side, boolean> = { w: false, b: false };
let lastTaunt = 0;
let lastSelect = 0;
let idleGap = 14000;
/** Bumped when a battle starts or ends, to cancel anything still waiting to be said. */
let epoch = 0;

interface SayOpts {
  /** Important lines ignore the chatter rate limit and are spoken even if a voice is busy. */
  high?: boolean;
  ttl?: number;
  volume?: number;
  role?: VoiceRole;
  silent?: boolean;
}

function push(b: Omit<Bubble, 'id'>, ttl: number) {
  const id = seq++;
  useBarks.setState((s) => ({
    // one bubble per speaker, three at most
    bubbles: [...s.bubbles.filter((x) => x.pieceId !== b.pieceId || b.pieceId === null).slice(-2), { ...b, id }],
    ticker: [...s.ticker.slice(-2), { id, side: b.side, speaker: b.speaker, text: b.text }],
  }));
  setTimeout(() => useBarks.setState((s) => ({ bubbles: s.bubbles.filter((x) => x.id !== id) })), ttl);
  setTimeout(() => useBarks.setState((s) => ({ ticker: s.ticker.filter((x) => x.id !== id) })), ttl + 2200);
  return id;
}

/** A piece speaks: bubble over its head, subtitle, and voice. */
export function say(p: PieceState, text: string, o: SayOpts = {}): boolean {
  const now = performance.now();
  if (!text) return false;
  if (!o.high && (now - lastAt < 2400 || useBarks.getState().bubbles.length >= 2)) return false;
  if (text === lastText && now - lastAt < 8000) return false;
  lastAt = now;
  lastText = text;
  const [x, z] = squareWorld(p.square);
  push({ pieceId: p.id, type: p.type, x, z, side: p.color, speaker: p.short, text, loud: !!o.high }, o.ttl ?? Math.min(4200, 2300 + text.length * 28));
  if (!o.silent) speak(text, { role: o.role ?? roleOf(p), polite: !o.high, volume: o.volume ?? (o.high ? 0.95 : 0.7) });
  return true;
}

/** The ranks speak as one: subtitle only. */
export function crowdSay(side: Side, text: string) {
  const id = seq++;
  const speaker = side === 'w' ? 'The host of Aurelia' : 'The Dominion horde';
  useBarks.setState((s) => ({ ticker: [...s.ticker.slice(-2), { id, side, speaker, text }] }));
  setTimeout(() => useBarks.setState((s) => ({ ticker: s.ticker.filter((x) => x.id !== id) })), 4200);
}

export function clearBarks() {
  useBarks.setState({ bubbles: [], ticker: [] });
}

const alive = (side: Side) => useGame.getState().pieces.filter((p) => p.color === side && !p.dying);
function someone(side: Side, exclude?: string, prefer?: PieceSymbol): PieceState | null {
  const all = alive(side).filter((p) => p.id !== exclude);
  if (!all.length) return null;
  const pref = prefer ? all.filter((p) => p.type === prefer) : [];
  const pool = pref.length ? pref : all;
  return pool[Math.floor(Math.random() * pool.length)];
}
const kingOf = (side: Side) => alive(side).find((p) => p.type === 'k') ?? null;
const current = (id: string) => useGame.getState().pieces.find((p) => p.id === id) ?? null;

/** Run later, unless the battle has been replaced or abandoned meanwhile. */
function later(ms: number, fn: () => void) {
  const gid = useGame.getState().gameId;
  const ep = epoch;
  setTimeout(() => {
    const s = useGame.getState();
    // lines queued before the battle ended (or restarted) are forgotten
    if (s.gameId !== gid || s.phase === 'title' || ep !== epoch) return;
    fn();
  }, ms);
}

/** Quick Battle and the Black Throne decide the whole war; every other field is local. */
function isWar() {
  const battle = useGame.getState().battle;
  return !battle || battle.kind === 'free' || battle.sourceId === 'throne';
}

function vars(extra: Record<string, string | undefined> = {}) {
  const battle = useGame.getState().battle;
  const title = battle?.title && battle.kind !== 'free' ? `This is ${battle.title.replace(/[.!]+$/, '')}.` : '';
  const war = isWar();
  const commander = (battle?.enemyCommander ?? 'the Dread Lord').replace(/^The /, 'the ');
  const lord = war ? 'the Dread Lord' : (kingOf('b')?.short ?? commander).replace(/^The /, 'the ');
  return { commander, lord, title, king: kingOf('w')?.short, ...extra };
}

function checkLow() {
  for (const side of ['w', 'b'] as const) {
    if (lowWarned[side]) continue;
    const mine = alive(side).filter((p) => !p.temp);
    const heavy = mine.filter((p) => p.type !== 'p' && p.type !== 'k').length;
    if (mine.length <= 6 || (heavy <= 1 && mine.length <= 9)) {
      lowWarned[side] = true;
      const sp = someone(side, undefined, side === 'w' ? 'p' : 'n') ?? kingOf(side);
      if (sp) say(sp, B.pick(B.LOW[side]), { high: true });
      return;
    }
  }
}

function handle(e: GameEvent) {
  const now = performance.now();
  switch (e.type) {
    case 'battleStart': {
      epoch++;
      stopVoices();
      clearBarks();
      warmVoices();
      lowWarned = { w: false, b: false };
      lastAt = now;
      lastTaunt = now;
      idleGap = 9000;
      later(350, () => {
        shout('horn', 0.7);
        shout('march', 0.55);
      });
      later(1300, () => {
        const k = kingOf('w');
        if (k) say(k, B.fill(B.pick(B.START_W), vars()), { high: true, ttl: 4600 });
      });
      later(3300, () => {
        shout('warcry', 0.95);
        crowdSay('w', B.pick(B.START_RANKS));
      });
      later(5600, () => {
        const k = kingOf('b');
        if (k) say(k, B.fill(B.pick(B.START_B), vars()), { high: true, ttl: 4200 });
        later(1500, () => shout('jeer', 0.55));
      });
      break;
    }
    case 'select': {
      if (now - lastSelect < 1500) break;
      lastSelect = now;
      if (Math.random() < 0.8) say(e.piece, B.pick(B.SELECT[e.piece.color][e.piece.type], lastText));
      break;
    }
    case 'move': {
      const p = e.piece;
      if (e.capture) {
        say(p, B.pick(B.ATTACK[p.color]), { high: true, ttl: 1500, volume: 1 });
        if (p.type === 'n') shout('hooves', 0.6);
        later(e.durationMs * 0.8, () => shout('clash', 0.7));
      } else {
        if (p.type === 'n') shout('hooves', 0.35);
        if (Math.random() < (p.color === 'w' ? 0.5 : 0.35)) {
          later(120, () => {
            const cur = current(p.id);
            if (cur) say(cur, B.pick(B.MOVE[p.color][p.type]));
          });
        }
      }
      break;
    }
    case 'capture': {
      const v = e.victim;
      const killer = e.killer;
      const winSide = killer ? killer.color : other(v.color);
      const great = v.type === 'q' || v.type === 'r';
      // the crowd
      if (winSide === 'w') {
        later(250, () => shout('cheer', great ? 1 : 0.75));
        later(900, () => crowdSay('w', great ? 'AURELIA! AURELIA!' : 'Huzzah!'));
      } else {
        later(200, () => shout('groan', great ? 0.95 : 0.7));
        later(1100, () => shout('jeer', great ? 0.8 : 0.55));
      }
      const tokens = vars({ victim: v.short, killer: killer?.short });
      // the killer boasts, or a comrade cheers
      if (killer) later(750, () => {
        const k = current(killer.id);
        if (k && Math.random() < 0.6) say(k, B.fill(B.pick(B.BOAST[winSide]), tokens), { high: true });
        else {
          const c = someone(winSide, killer.id);
          if (c) say(c, B.fill(B.pick(B.CHEER[winSide]), tokens), { high: true });
        }
      });
      // the victim's comrades cry out
      later(2300, () => {
        const c = someone(v.color, v.id);
        if (!c) return;
        const pool = e.cause === 'fire' ? B.FIRE_DEATH[v.color] : great && Math.random() < 0.6 ? B.MOURN_GREAT[v.color].filter((l) => v.type === 'q' || !l.includes('Queen')) : B.MOURN[v.color];
        say(c, B.fill(B.pick(pool), tokens), { high: true });
      });
      later(4200, checkLow);
      break;
    }
    case 'check': {
      const def = other(e.attacker);
      shout('shields', 0.8);
      later(300, () => {
        const k = kingOf(def);
        if (k) say(k, B.pick(B.KING_IN_CHECK[def]), { high: true });
      });
      later(1500, () => {
        if (def === 'w') {
          const c = someone('w', kingOf('w')?.id);
          if (c) say(c, B.fill(B.pick(B.CHECK_DEFEND.w), vars()), { high: true });
        } else {
          const c = someone('w');
          if (c) say(c, B.fill(B.pick(B.CHECK_ATTACK.w), vars()), { high: true });
        }
      });
      if (def === 'w') later(2900, () => {
        const c = someone('b');
        if (c) say(c, B.pick(B.CHECK_ATTACK.b));
      });
      break;
    }
    case 'card': {
      const lines = B.CARD_LINES[e.side][e.card];
      later(350, () => {
        const caster = (e.card === 'divine' || e.card === 'firestorm' || e.card === 'freeze' || e.card === 'summon' ? someone(e.side, undefined, 'b') : null) ?? kingOf(e.side) ?? someone(e.side);
        if (caster) say(caster, B.pick(lines.cast), { high: true });
      });
      later(2100, () => {
        const r = someone(other(e.side), undefined, 'p');
        if (r) say(r, B.pick(lines.react), { high: true });
      });
      if (e.side === 'w') later(500, () => shout('cheer', 0.4));
      else later(500, () => shout('jeer', 0.45));
      break;
    }
    case 'turn': {
      if (e.side === 'w' && Math.random() < 0.22) {
        later(700, () => {
          const c = someone('w', undefined, 'p');
          if (c) say(c, B.pick(B.YOUR_TURN));
        });
      }
      break;
    }
    case 'aiThinking': {
      if (now - lastTaunt > 9000 && Math.random() < 0.55) {
        lastTaunt = now;
        later(250, () => {
          const c = Math.random() < 0.4 ? kingOf('b') : someone('b');
          if (c) say(c, B.fill(B.pick(B.TAUNT, lastText), vars()));
        });
      }
      break;
    }
    case 'gameover': {
      epoch++;
      stopVoices();
      clearBarks();
      shout('horn', 0.85);
      if (e.winner === 'w') {
        later(500, () => shout('cheer', 1));
        later(1500, () => shout('warcry', 0.9));
        later(700, () => {
          const k = kingOf('w');
          if (k) say(k, B.fill(B.pick(isWar() ? B.WIN_W : B.WIN_W_LOCAL), vars()), { high: true, ttl: 5000 });
        });
        later(2300, () => {
          const c = someone('w', kingOf('w')?.id);
          if (c) say(c, B.pick(B.WIN_W_RANKS), { high: true, ttl: 4500 });
          crowdSay('w', 'AURELIA! AURELIA! AURELIA!');
        });
        later(3600, () => {
          const k = kingOf('b');
          if (k) say(k, B.pick(isWar() ? B.LOSE_B : B.LOSE_B_LOCAL), { high: true, ttl: 4500 });
        });
      } else if (e.winner === 'b') {
        later(400, () => shout('groan', 1));
        later(1300, () => shout('jeer', 0.9));
        later(700, () => {
          const k = kingOf('b');
          if (k) say(k, B.pick(isWar() ? B.WIN_B : B.WIN_B_LOCAL), { high: true, ttl: 5000 });
        });
        later(2500, () => {
          const c = someone('w', kingOf('w')?.id) ?? kingOf('w');
          if (c) say(c, B.pick(isWar() ? B.LOSE_W : B.LOSE_W_LOCAL), { high: true, ttl: 4500 });
        });
      } else {
        later(700, () => {
          const k = kingOf('w');
          if (k) say(k, B.pick(B.DRAW), { high: true, ttl: 4500 });
        });
      }
      break;
    }
  }
}

/** Soldiers mutter when the field goes quiet. Called about once a second while a battle is on screen. */
export function idleTick() {
  const s = useGame.getState();
  if (s.phase !== 'playing') return;
  const now = performance.now();
  if (now - lastAt < idleGap) return;
  idleGap = 12000 + Math.random() * 8000;
  const side: Side = Math.random() < 0.68 ? 'w' : 'b';
  const sp = someone(side, undefined, 'p');
  if (sp) say(sp, B.pick(B.IDLE[side], lastText), { volume: 0.45 });
  else lastAt = now;
}

let wired = false;
export function wireDirector() {
  if (wired) return;
  wired = true;
  onGameEvent(handle);
}
