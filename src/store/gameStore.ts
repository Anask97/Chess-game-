import { create } from 'zustand';
import { Chess, type Move } from 'chess.js';
import { BALANCE, CARDS, CENTER_SQUARES, DECK_LIST, shuffle } from '../game/cards';
import { makeDealer, tempIdentity } from '../game/names';
import {
  ALL_SQUARES,
  ambushSquares,
  firestormTargets,
  fortifyTargets,
  hasLegalMove,
  kingSquare,
  other,
  protectedSquares,
  rallyDestinations,
  rallyFen,
  rallySources,
  rankNum,
  ransomSquares,
  safeLoad,
  shieldedMoves,
  summonSquares,
  teleportDestinations,
  teleportFen,
  teleportSources,
  withBoard,
} from '../game/rules';
import * as Chron from '../game/chronicle';
import { chooseAiCard } from '../game/aiCards';
import { requestAiMove } from '../game/aiClient';
import { emitGameEvent } from '../game/events';
import type { BattleConfig, Identity } from '../campaign/types';
import { initAudio, play, setMuted, type SoundName } from '../audio/sound';
import { flash, shake, slowMo } from '../three/cinema';
import type {
  Announcement,
  CardAction,
  CardId,
  ChronicleEntry,
  ChronicleKind,
  FallenRecord,
  Floater,
  FxEvent,
  GameResult,
  PieceState,
  PieceSymbol,
  Shield,
  Side,
  SideState,
  Square,
} from '../game/types';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let seq = 1;
const nid = () => seq++;

export function moveDuration(from: Square, to: Square, type: PieceSymbol): number {
  const dx = from.charCodeAt(0) - to.charCodeAt(0);
  const dz = from.charCodeAt(1) - to.charCodeAt(1);
  const dist = Math.sqrt(dx * dx + dz * dz);
  return type === 'n' ? 0.62 : Math.min(0.85, 0.38 + dist * 0.06);
}

export interface Pending {
  uid: string;
  card: CardId;
  step: 'confirm' | 'target' | 'source' | 'dest' | 'pickFallen';
  targets: Square[];
  sourceId?: string;
  fallenId?: string;
  fallenOptions?: FallenRecord[];
  prompt: string;
}

interface State {
  phase: 'title' | 'playing' | 'over';
  /** The battle being fought (null on the title screen). */
  battle: BattleConfig | null;
  gameId: number;
  fen: string;
  turn: Side;
  pieces: PieceState[];
  sides: Record<Side, SideState>;
  shields: Record<Side, Shield>;
  frozen: Record<Side, boolean>;
  selectedId: string | null;
  hoveredId: string | null;
  moveTargets: { square: Square; capture: boolean }[];
  pending: Pending | null;
  cardPlayedThisTurn: boolean;
  busy: boolean;
  aiThinking: boolean;
  lastMove: { from: Square; to: Square } | null;
  checkSide: Side | null;
  chronicle: ChronicleEntry[];
  fx: FxEvent[];
  announcements: Announcement[];
  floaters: Floater[];
  firstBlood: boolean;
  positions: Record<string, number>;
  result: GameResult | null;
  muted: boolean;
  chronicleOpen: boolean;
  drawFlash: number;

  startGame: (config?: BattleConfig) => void;
  backToTitle: () => void;
  clickSquare: (sq: Square) => void;
  hover: (id: string | null) => void;
  selectCard: (uid: string) => void;
  cancelCard: () => void;
  confirmCard: () => void;
  pickFallen: (id: string) => void;
  toggleMute: () => void;
  toggleChronicle: (open?: boolean) => void;
  removeFx: (id: number) => void;
}

const emptyShield = (): Shield => ({ fortifyId: null, divine: false });

function newSide(startGold: number = BALANCE.startGold, extra: CardId[] = []): SideState {
  const deck = shuffle(DECK_LIST);
  const ids = [...extra.slice(0, BALANCE.handMax)];
  while (ids.length < BALANCE.startHand) ids.push(deck.shift()!);
  const hand = ids.map((id) => ({ uid: `c${nid()}`, id }));
  return { gold: startGold, goldEarned: 0, hand, deck, turnsTaken: 0, fallen: [], cardsPlayed: 0, captures: 0 };
}

/** A battle FEN is usable if chess.js accepts it, White moves first and the game is not already over. */
function battleFen(config?: BattleConfig | null): string {
  const std = new Chess().fen();
  if (!config?.fen) return std;
  const c = safeLoad(config.fen);
  if (!c || c.turn() !== 'w' || c.isGameOver()) return std;
  return c.fen();
}

function initialPieces(fen?: string, roster?: Record<string, Identity>): PieceState[] {
  const c = fen ? new Chess(fen) : new Chess();
  const dealers = { w: makeDealer('w'), b: makeDealer('b') };
  const out: PieceState[] = [];
  for (const sq of ALL_SQUARES) {
    const pc = c.get(sq);
    if (!pc) continue;
    const id = `${pc.color}${pc.type}${sq}`;
    const ident = roster?.[id] ?? dealers[pc.color](pc.type);
    out.push({ id, type: pc.type, color: pc.color, square: sq, short: ident.short, name: ident.name, trait: ident.trait });
  }
  return out;
}

const posKey = (fen: string) => fen.split(' ').slice(0, 3).join(' ');

function checkSideOf(fen: string): Side | null {
  const c = safeLoad(fen);
  if (!c) return null;
  return c.inCheck() ? c.turn() : null;
}

export const useGame = create<State>((set, get) => {
  // ------------------------------------------------------------------ helpers
  const alive = (gid: number) => get().gameId === gid && get().phase === 'playing';

  const chron = (text: string, side: Side | 'n', kind: ChronicleKind) => {
    const turn = parseInt(get().fen.split(' ')[5] || '1', 10);
    set((s) => ({ chronicle: [...s.chronicle, { id: nid(), text, side, kind, turn }] }));
  };

  const announce = (a: Omit<Announcement, 'id'>, ms?: number) => {
    const id = nid();
    set((s) => ({ announcements: [...s.announcements, { ...a, id }] }));
    const dur = ms ?? (a.kind === 'death' ? 3400 : a.kind === 'card' ? 2100 : a.kind === 'banner' ? 1700 : 2400);
    setTimeout(() => set((s) => ({ announcements: s.announcements.filter((x) => x.id !== id) })), dur);
  };

  const pushFx = (f: Omit<FxEvent, 'id'>) => set((s) => ({ fx: [...s.fx, { ...f, id: nid() }] }));

  const floater = (side: Side, amount: number, label: string) => {
    const id = nid();
    set((s) => ({ floaters: [...s.floaters, { id, side, amount, label }] }));
    setTimeout(() => set((s) => ({ floaters: s.floaters.filter((x) => x.id !== id) })), 2200);
  };

  const pieceAt = (sq: Square) => get().pieces.find((p) => p.square === sq && !p.dying) ?? null;

  const playerMoves = (): Move[] => {
    const s = get();
    if (s.turn !== 'w') return [];
    return shieldedMoves(s.fen, protectedSquares(s.pieces, s.shields.b, 'b'));
  };

  /** Removes a dying piece with a dramatic shatter and records the fallen. */
  const killPiece = (victimId: string, killer: PieceState | null, cause: 'steel' | 'fire') => {
    const s = get();
    const victim = s.pieces.find((p) => p.id === victimId);
    if (!victim) return;
    const sq = victim.square;
    const rec: FallenRecord = {
      id: victim.id,
      short: victim.short,
      name: victim.name,
      type: victim.type,
      color: victim.color,
      temp: !!victim.temp,
      cause: cause === 'fire' ? 'Consumed by the firestorm' : killer ? `Slain by ${killer.short}` : 'Fell in battle',
      turn: parseInt(s.fen.split(' ')[5] || '1', 10),
      piece: { ...victim, dying: false },
    };
    set((st) => ({
      pieces: st.pieces.filter((p) => p.id !== victimId),
      sides: {
        ...st.sides,
        [victim.color]: { ...st.sides[victim.color], fallen: [...st.sides[victim.color].fallen, rec] },
      },
    }));
    pushFx({ kind: 'shatter', square: sq, color: victim.color, pieceType: victim.type, fire: cause === 'fire' });
    emitGameEvent({ type: 'capture', victim, killer, cause, square: sq });
    const big = victim.type === 'q' || victim.type === 'r';
    slowMo(big ? 900 : 650, big ? 0.15 : 0.22);
    shake(big ? 0.45 : 0.3);
    flash(big ? 1 : 0.6);
    play('capture', 1, big ? 0.85 : 1);

    const line = cause === 'fire' ? `${victim.short} is consumed by fire from the heavens.` : Chron.deathLine(victim, killer, sq);
    if (!get().firstBlood && killer && !victim.temp) {
      set({ firstBlood: true });
      chron(Chron.firstBloodLine(killer, victim), killer.color, 'blood');
      announce({ kind: 'banner', text: 'First Blood', side: killer.color }, 1800);
    }
    chron(line, victim.color, 'death');
    announce({ kind: 'death', text: line, sub: victim.temp ? undefined : `“${victim.trait}”`, side: victim.color });
  };

  const draw = (side: Side) => {
    const s = get();
    const st = s.sides[side];
    if (st.hand.length >= BALANCE.handMax) return;
    let deck = st.deck;
    if (!deck.length) deck = shuffle(DECK_LIST);
    const [id, ...rest] = deck;
    set({ sides: { ...s.sides, [side]: { ...st, deck: rest, hand: [...st.hand, { uid: `c${nid()}`, id }] } } });
    if (side === 'w') {
      play('draw');
      set({ drawFlash: nid() });
      announce({ kind: 'info', text: `You draw a card: ${CARDS[id].name}` }, 1900);
    }
  };

  /** What the chronicle needs to know about the battle being fought. */
  const battleCtx = (): Chron.BattleCtx | undefined => {
    const b = get().battle;
    if (!b) return undefined;
    const king = get().pieces.find((p) => p.color === 'b' && p.type === 'k' && !p.temp);
    return {
      scope: b.kind === 'free' || b.sourceId === 'throne' ? 'war' : b.kind,
      commander: b.enemyCommander,
      enemyKing: king?.short ?? b.enemyCommander,
      title: b.title,
    };
  };

  const finish = async (gid: number, winner: Side | null, reason: string) => {
    const s = get();
    if (winner) {
      chron(Chron.mateLine(winner, battleCtx()), winner, 'mate');
      announce({ kind: 'banner', text: 'Checkmate', side: winner }, 2600);
    } else {
      chron(`The war grinds to a halt — ${reason.toLowerCase()}.`, 'n', 'mate');
      announce({ kind: 'banner', text: reason }, 2600);
    }
    slowMo(1400, 0.3);
    emitGameEvent({ type: 'gameover', winner, reason });
    set({ busy: true, aiThinking: false, selectedId: null, moveTargets: [], pending: null });
    await sleep(2600);
    if (get().gameId !== gid) return;
    const saga = Chron.closingSaga(
      winner,
      s.sides.w.fallen.filter((f) => !f.temp).length,
      s.sides.b.fallen.filter((f) => !f.temp).length,
      s.sides.w.cardsPlayed + s.sides.b.cardsPlayed,
      battleCtx(),
    );
    play(winner === 'b' ? 'defeat' : 'victory');
    set({ phase: 'over', result: { winner, reason, saga } });
  };

  /** Returns true if the game ended. */
  const checkGameOver = (gid: number): boolean => {
    const s = get();
    const c = safeLoad(s.fen);
    if (!c) return false;
    if (c.isCheckmate()) {
      void finish(gid, other(c.turn()), 'Checkmate');
      return true;
    }
    if (c.isStalemate()) {
      void finish(gid, null, 'Stalemate');
      return true;
    }
    if (c.isInsufficientMaterial()) {
      void finish(gid, null, 'Neither army can win');
      return true;
    }
    if (c.isDrawByFiftyMoves()) {
      void finish(gid, null, 'Fifty moves without blood');
      return true;
    }
    if ((s.positions[posKey(s.fen)] ?? 0) >= 3) {
      void finish(gid, null, 'The armies circle endlessly');
      return true;
    }
    return false;
  };

  const notePosition = () => {
    const k = posKey(get().fen);
    set((s) => ({ positions: { ...s.positions, [k]: (s.positions[k] ?? 0) + 1 }, checkSide: checkSideOf(s.fen) }));
  };

  const announceCheckIfAny = (attacker: Side) => {
    const c = safeLoad(get().fen);
    if (c && c.inCheck()) {
      play('check');
      emitGameEvent({ type: 'check', attacker });
      announce({ kind: 'banner', text: 'Check', side: attacker }, 1500);
      chron(Chron.checkLine(attacker, battleCtx()), attacker, 'check');
      shake(0.12);
    }
  };

  // ------------------------------------------------------------ turn engine
  const endTurn = async (gid: number, side: Side, captureGold: number) => {
    if (!alive(gid)) return;
    notePosition();
    const s = get();
    const center = s.pieces.filter((p) => p.color === side && !p.dying && (CENTER_SQUARES as readonly string[]).includes(p.square)).length;
    const income = BALANCE.surviveGold + center * BALANCE.centerGold + captureGold;
    const st = s.sides[side];
    const turnsTaken = st.turnsTaken + 1;
    set({
      sides: { ...s.sides, [side]: { ...st, gold: st.gold + income, goldEarned: st.goldEarned + income, turnsTaken } },
      // shields of the other side protected them during THIS turn — they now expire
      shields: { ...s.shields, [other(side)]: emptyShield() },
      cardPlayedThisTurn: false,
    });
    const parts = [`+${BALANCE.surviveGold} survived`];
    if (center) parts.push(`+${center * BALANCE.centerGold} center`);
    if (captureGold) parts.push(`+${captureGold} spoils`);
    floater(side, income, parts.join(' · '));
    if (side === 'w') play('coin', captureGold ? 1 : 0.6);
    if (turnsTaken % BALANCE.drawEvery === 0) draw(side);

    if (checkGameOver(gid)) return;
    await beginTurn(gid, other(side));
  };

  const beginTurn = async (gid: number, side: Side): Promise<void> => {
    if (!alive(gid)) return;
    // Temporary pieces fade at the start of their owner's turn.
    const temps = get().pieces.filter((p) => p.color === side && p.temp && !p.dying);
    for (const t of temps) {
      const life = t.temp!.life - 1;
      if (life > 0) {
        set((s) => ({ pieces: s.pieces.map((p) => (p.id === t.id ? { ...p, temp: { ...p.temp!, life } } : p)) }));
        continue;
      }
      const fen = get().fen;
      const next = withBoard(fen, (b) => b.delete(t.square), { turn: side });
      const c = safeLoad(next);
      const enemyK = c ? kingSquare(c, other(side)) : null;
      const ok = c && enemyK && !c.isAttacked(enemyK, side) && hasLegalMove(c);
      if (ok) {
        set((s) => ({ fen: next, pieces: s.pieces.filter((p) => p.id !== t.id) }));
        pushFx({ kind: 'vanish', square: t.square, color: side });
        play('vanish');
        chron(Chron.vanishLine(t), side, 'event');
        await sleep(700);
        if (!alive(gid)) return;
      } else {
        set((s) => ({ pieces: s.pieces.map((p) => (p.id === t.id ? { ...p, temp: { ...p.temp!, life: 1 } } : p)) }));
      }
    }

    // Freeze: this side loses its move.
    if (get().frozen[side]) {
      set((s) => ({ frozen: { ...s.frozen, [side]: false } }));
      const c = safeLoad(get().fen);
      if (c && c.inCheck()) {
        chron(Chron.iceShatterLine(side), side, 'event');
        announce({ kind: 'info', text: 'The ice shatters!' });
        play('freeze', 0.6, 1.4);
      } else {
        const skip = withBoard(get().fen, () => {}, { turn: other(side) });
        const c2 = safeLoad(skip);
        if (c2 && hasLegalMove(c2)) {
          set({ fen: skip, turn: other(side), checkSide: null });
          announce({ kind: 'banner', text: 'Frozen', side: other(side) }, 1700);
          chron(Chron.frozenSkipLine(side), other(side), 'event');
          play('freeze', 0.7, 0.8);
          await sleep(1500);
          if (!alive(gid)) return;
          return beginTurn(gid, other(side));
        }
      }
    }

    set({ turn: side, checkSide: checkSideOf(get().fen) });
    emitGameEvent({ type: 'turn', side });
    if (side === 'w') {
      set({ busy: false, aiThinking: false });
    } else {
      await runAi(gid);
    }
  };

  const executeMove = async (side: Side, from: Square, to: Square) => {
    const s = get();
    const gid = s.gameId;
    const c = new Chess(s.fen);
    let m: Move;
    try {
      m = c.move({ from, to, promotion: 'q' });
    } catch {
      return false;
    }
    const mover = s.pieces.find((p) => p.square === from && !p.dying);
    if (!mover) return false;
    const pieces = s.pieces.map((p) => ({ ...p }));
    let victimId: string | null = null;
    if (m.captured) {
      const vsq: Square = m.flags.includes('e') ? ((m.to[0] + m.from[1]) as Square) : m.to;
      const v = pieces.find((p) => p.square === vsq && !p.dying);
      if (v) {
        v.dying = true;
        victimId = v.id;
      }
    }
    const mv = pieces.find((p) => p.id === mover.id)!;
    mv.square = to;
    if (m.promotion) mv.type = m.promotion as PieceSymbol;
    if (m.flags.includes('k') || m.flags.includes('q')) {
      const r = side === 'w' ? '1' : '8';
      const [rf, rt] = m.flags.includes('k') ? ['h' + r, 'f' + r] : ['a' + r, 'd' + r];
      const rook = pieces.find((p) => p.square === rf && !p.dying);
      if (rook) rook.square = rt as Square;
    }
    set({
      fen: c.fen(),
      pieces,
      lastMove: { from, to },
      selectedId: null,
      moveTargets: [],
      busy: true,
      pending: null,
    });
    const dur = moveDuration(from, to, mover.type) * 1000;
    emitGameEvent({ type: 'move', piece: mover, from, to, capture: !!victimId, durationMs: dur });
    setTimeout(() => {
      if (get().gameId === gid) play('move', 1, mover.type === 'n' ? 0.9 : 1);
    }, dur * 0.85);

    let captureGold = 0;
    if (victimId) {
      const victim = s.pieces.find((p) => p.id === victimId)!;
      captureGold = victim.temp ? BALANCE.tempCaptureGold : BALANCE.captureGold[victim.type];
      await sleep(dur * 0.9);
      if (get().gameId !== gid) return true;
      killPiece(victimId, mover, 'steel');
      set((st) => ({ sides: { ...st.sides, [side]: { ...st.sides[side], captures: st.sides[side].captures + 1 } } }));
      await sleep(900);
    } else {
      await sleep(dur + 120);
    }
    if (get().gameId !== gid) return true;
    if (m.flags.includes('k') || m.flags.includes('q')) chron(Chron.castleLine(side), side, 'event');
    if (m.promotion) {
      chron(Chron.promotionLine(mv), side, 'event');
      announce({ kind: 'info', text: `${mv.short} is crowned a Queen!` });
      play('magic', 0.6);
      pushFx({ kind: 'ransom', square: to, color: side });
    }
    announceCheckIfAny(side);
    await sleep(c.inCheck() ? 450 : 150);
    await endTurn(gid, side, captureGold);
    return true;
  };

  const runAi = async (gid: number) => {
    set({ aiThinking: true, busy: true });
    emitGameEvent({ type: 'aiThinking' });
    await sleep(700);
    if (!alive(gid)) return;
    // 1. Consider a card.
    const s = get();
    const decision = get().battle?.enemyCards === false ? null : chooseAiCard({
      fen: s.fen,
      pieces: s.pieces,
      hand: s.sides.b.hand,
      gold: s.sides.b.gold,
      fallen: s.sides.b.fallen,
      cardPlayedThisTurn: s.cardPlayedThisTurn,
    });
    if (decision) {
      set({ aiThinking: false });
      const usesMove = CARDS[decision.action.card].usesMove;
      const ok = await playCard('b', decision.uid, decision.action);
      if (!alive(gid)) return;
      if (ok && usesMove) return;
      set({ aiThinking: true });
      await sleep(300);
    }
    // 2. Search for a move.
    const st = get();
    const prot = [...protectedSquares(st.pieces, st.shields.w, 'w')];
    const t0 = performance.now();
    const depth = st.battle?.aiDepth ?? 3;
    const res = await requestAiMove(st.fen, prot, depth, st.battle?.aiTimeMs ?? (depth >= 3 ? 1700 : 900), st.frozen.w);
    const elapsed = performance.now() - t0;
    if (elapsed < 500) await sleep(500 - elapsed);
    if (!alive(gid)) return;
    set({ aiThinking: false });
    if (!res) {
      // Should not happen (game over is detected earlier); fall back to any legal move.
      const any = shieldedMoves(get().fen, new Set(prot))[0];
      if (any) await executeMove('b', any.from, any.to);
      return;
    }
    await executeMove('b', res.from as Square, res.to as Square);
  };

  // ---------------------------------------------------------------- cards
  const playCard = async (side: Side, uid: string, action: CardAction): Promise<boolean> => {
    const s = get();
    const gid = s.gameId;
    const st = s.sides[side];
    const inst = st.hand.find((c) => c.uid === uid);
    if (!inst || inst.id !== action.card || s.turn !== side || s.cardPlayedThisTurn) return false;
    const def = CARDS[inst.id];
    if (st.gold < def.cost) return false;

    let fen = s.fen;
    const pieces = s.pieces.map((p) => ({ ...p }));
    const shields = { ...s.shields, [side]: { ...s.shields[side] } };
    const frozen = { ...s.frozen };
    let fallen = st.fallen;
    let detail = '';
    let sound: SoundName = def.kind === 'magic' ? 'magic' : 'card';
    const fx: Omit<FxEvent, 'id'>[] = [];
    let fireVictim: string | null = null;
    let moveFrom: Square | null = null;
    let moveTo: Square | null = null;

    switch (action.card) {
      case 'fortify': {
        const p = pieces.find((x) => x.id === action.pieceId && x.color === side && x.type !== 'k' && !x.dying);
        if (!p) return false;
        shields[side].fortifyId = p.id;
        detail = p.name;
        fx.push({ kind: 'fortify', square: p.square, side });
        sound = 'shield';
        break;
      }
      case 'divine': {
        shields[side].divine = true;
        fx.push({ kind: 'divine', side });
        sound = 'shield';
        break;
      }
      case 'freeze': {
        frozen[other(side)] = true;
        fx.push({ kind: 'freezeWave', side: other(side) });
        sound = 'freeze';
        break;
      }
      case 'firestorm': {
        const targets = firestormTargets(fen, side);
        if (!targets.length) return false;
        const sq = targets[Math.floor(Math.random() * targets.length)];
        const v = pieces.find((x) => x.square === sq && !x.dying);
        if (!v) return false;
        v.dying = true;
        fireVictim = v.id;
        detail = v.short;
        fen = withBoard(fen, (b) => b.delete(sq));
        fx.push({ kind: 'firestorm', square: sq });
        sound = 'fire';
        break;
      }
      case 'ambush':
      case 'summon': {
        const kind = action.card;
        const type: PieceSymbol = kind === 'summon' ? 'n' : 'p';
        const valid = (kind === 'summon' ? summonSquares : ambushSquares)(fen, side);
        if (!valid.includes(action.square)) return false;
        fen = withBoard(fen, (b) => b.set(action.square, { type, color: side }));
        const ident = tempIdentity(kind, side);
        pieces.push({
          id: `${side}-${kind}-${nid()}`,
          type,
          color: side,
          square: action.square,
          ...ident,
          temp: { kind, life: kind === 'summon' ? BALANCE.summonLife : BALANCE.ambushLife },
          spawn: kind,
          spawnKey: nid(),
        });
        fx.push({ kind, square: action.square, color: side });
        detail = action.square.toUpperCase();
        sound = kind === 'summon' ? 'summon' : 'card';
        break;
      }
      case 'ransom': {
        const rec = st.fallen.find((f) => f.id === action.fallenId && !f.temp);
        if (!rec) return false;
        if (!ransomSquares(fen, side, rec.type).includes(action.square)) return false;
        fen = withBoard(fen, (b) => b.set(action.square, { type: rec.type, color: side }));
        pieces.push({
          ...rec.piece,
          id: `${rec.id.split('~')[0]}~${nid()}`,
          type: rec.type,
          square: action.square,
          dying: false,
          temp: undefined,
          spawn: 'ransom',
          spawnKey: nid(),
        });
        fallen = st.fallen.filter((f) => f.id !== rec.id);
        fx.push({ kind: 'ransom', square: action.square, color: side });
        detail = rec.name;
        sound = 'magic';
        break;
      }
      case 'teleport': {
        const p = pieces.find((x) => x.id === action.pieceId && x.color === side && !x.dying);
        if (!p || !teleportDestinations(fen, side, p.square).includes(action.square)) return false;
        moveFrom = p.square;
        moveTo = action.square;
        fen = teleportFen(fen, side, p.square, action.square);
        fx.push({ kind: 'portal', from: p.square, to: action.square, color: side });
        p.square = action.square;
        p.spawn = 'portal';
        p.spawnKey = nid();
        detail = p.name;
        sound = 'portal';
        break;
      }
      case 'rally': {
        const p = pieces.find((x) => x.id === action.pieceId && x.color === side && x.type === 'p' && !x.dying);
        if (!p || !rallyDestinations(fen, side, p.square).includes(action.square)) return false;
        moveFrom = p.square;
        moveTo = action.square;
        fen = rallyFen(fen, side, p.square, action.square);
        fx.push({ kind: 'rally', square: p.square, color: side });
        p.square = action.square;
        if (rankNum(action.square) === 1 || rankNum(action.square) === 8) p.type = 'q';
        detail = p.name;
        sound = 'card';
        break;
      }
    }

    set({
      fen,
      pieces,
      shields,
      frozen,
      cardPlayedThisTurn: true,
      pending: null,
      selectedId: null,
      moveTargets: [],
      busy: true,
      sides: {
        ...s.sides,
        [side]: { ...st, gold: st.gold - def.cost, hand: st.hand.filter((c) => c.uid !== uid), cardsPlayed: st.cardsPlayed + 1, fallen },
      },
    });
    if (moveFrom && moveTo) set({ lastMove: { from: moveFrom, to: moveTo } });
    floater(side, -def.cost, def.name);
    announce({ kind: 'card', text: def.name, card: def.id, side });
    emitGameEvent({ type: 'card', side, card: def.id });
    play('card', 0.8);
    setTimeout(() => play(sound), 250);
    fx.forEach((f) => setTimeout(() => pushFx(f), 350));
    chron(Chron.cardLine(side, def.id, detail), side, 'card');
    if (def.kind === 'magic') flash(0.5);

    if (fireVictim) {
      await sleep(1250);
      if (get().gameId !== gid) return true;
      killPiece(fireVictim, null, 'fire');
      await sleep(700);
    } else {
      await sleep(def.id === 'teleport' ? 1500 : 1300);
    }
    if (!alive(gid)) return true;
    set({ checkSide: checkSideOf(get().fen) });

    if (def.usesMove) {
      announceCheckIfAny(side);
      await endTurn(gid, side, 0);
    } else if (side === 'w') {
      set({ busy: false });
    }
    return true;
  };

  // --------------------------------------------------------- player intents
  const playerSelect = (p: PieceState | null) => {
    if (!p || p.color !== 'w') {
      set({ selectedId: null, moveTargets: [] });
      return;
    }
    const moves = playerMoves().filter((m) => m.from === p.square);
    const seen = new Set<string>();
    const moveTargets = moves
      .filter((m) => (seen.has(m.to) ? false : (seen.add(m.to), true)))
      .map((m) => ({ square: m.to, capture: !!m.captured }));
    set({ selectedId: p.id, moveTargets });
    play('select');
    emitGameEvent({ type: 'select', piece: p });
  };

  const deny = (msg?: string) => {
    play('deny');
    if (msg) announce({ kind: 'info', text: msg }, 1800);
  };

  const handlePendingClick = (sq: Square) => {
    const s = get();
    const pd = s.pending!;
    if (!pd.targets.includes(sq)) {
      deny();
      return;
    }
    switch (pd.card) {
      case 'fortify': {
        const p = pieceAt(sq);
        if (p) void playCard('w', pd.uid, { card: 'fortify', pieceId: p.id });
        break;
      }
      case 'ambush':
      case 'summon':
        void playCard('w', pd.uid, { card: pd.card, square: sq });
        break;
      case 'ransom':
        if (pd.fallenId) void playCard('w', pd.uid, { card: 'ransom', fallenId: pd.fallenId, square: sq });
        break;
      case 'teleport':
      case 'rally': {
        if (pd.step === 'source') {
          const p = pieceAt(sq);
          if (!p) return;
          const targets = pd.card === 'teleport' ? teleportDestinations(s.fen, 'w', sq) : rallyDestinations(s.fen, 'w', sq);
          play('select');
          set({
            pending: {
              ...pd,
              step: 'dest',
              sourceId: p.id,
              targets,
              prompt: pd.card === 'teleport' ? `Choose where ${p.short} will reappear` : `Choose how far ${p.short} charges`,
            },
            selectedId: p.id,
          });
        } else if (pd.sourceId) {
          void playCard('w', pd.uid, { card: pd.card, pieceId: pd.sourceId, square: sq });
        }
        break;
      }
      default:
        break;
    }
  };

  // ------------------------------------------------------------------ state
  return {
    phase: 'title',
    battle: null,
    gameId: 0,
    fen: new Chess().fen(),
    turn: 'w',
    pieces: initialPieces(),
    sides: { w: newSide(), b: newSide() },
    shields: { w: emptyShield(), b: emptyShield() },
    frozen: { w: false, b: false },
    selectedId: null,
    hoveredId: null,
    moveTargets: [],
    pending: null,
    cardPlayedThisTurn: false,
    busy: true,
    aiThinking: false,
    lastMove: null,
    checkSide: null,
    chronicle: [],
    fx: [],
    announcements: [],
    floaters: [],
    firstBlood: false,
    positions: {},
    result: null,
    muted: false,
    chronicleOpen: false,
    drawFlash: 0,

    startGame: (config) => {
      initAudio();
      const gameId = get().gameId + 1;
      const battle = config ?? null;
      const fen = battleFen(battle);
      set({
        phase: 'playing',
        battle,
        gameId,
        fen,
        turn: 'w',
        pieces: initialPieces(fen, battle?.roster),
        sides: { w: newSide(battle?.playerStartGold, battle?.playerExtraCards), b: newSide(battle?.enemyStartGold) },
        shields: { w: emptyShield(), b: emptyShield() },
        frozen: { w: false, b: false },
        selectedId: null,
        hoveredId: null,
        moveTargets: [],
        pending: null,
        cardPlayedThisTurn: false,
        busy: false,
        aiThinking: false,
        lastMove: null,
        checkSide: null,
        chronicle: [],
        fx: [],
        announcements: [],
        floaters: [],
        firstBlood: false,
        positions: { [posKey(fen)]: 1 },
        result: null,
      });
      chron(battle?.intro ?? Chron.openingLine(), 'n', 'opening');
      announce({ kind: 'banner', text: battle?.title ?? 'To War!', side: 'w' }, 1800);
      emitGameEvent({ type: 'battleStart', battleId: battle?.id ?? null });
    },

    backToTitle: () => set((s) => ({ phase: 'title', gameId: s.gameId + 1, result: null, busy: true })),

    clickSquare: (sq) => {
      const s = get();
      if (s.phase !== 'playing' || s.turn !== 'w' || s.busy) return;
      if (s.pending) {
        if (s.pending.step === 'confirm' || s.pending.step === 'pickFallen') return;
        handlePendingClick(sq);
        return;
      }
      if (s.selectedId && s.moveTargets.some((t) => t.square === sq)) {
        const p = s.pieces.find((x) => x.id === s.selectedId);
        if (p) void executeMove('w', p.square, sq);
        return;
      }
      const p = pieceAt(sq);
      if (p && p.color === 'w') {
        if (p.id === s.selectedId) set({ selectedId: null, moveTargets: [] });
        else playerSelect(p);
      } else {
        set({ selectedId: null, moveTargets: [] });
      }
    },

    hover: (id) => {
      if (get().hoveredId !== id) set({ hoveredId: id });
    },

    selectCard: (uid) => {
      const s = get();
      if (s.pending?.uid === uid) {
        set({ pending: null, selectedId: null });
        return;
      }
      if (s.phase !== 'playing' || s.turn !== 'w' || s.busy) return deny('Wait for your turn.');
      if (s.cardPlayedThisTurn) return deny('Only one card may be played each turn.');
      const inst = s.sides.w.hand.find((c) => c.uid === uid);
      if (!inst) return;
      const def = CARDS[inst.id];
      if (s.sides.w.gold < def.cost) return deny(`Not enough gold — ${def.name} costs ${def.cost}.`);
      const base = { uid, card: inst.id };
      let pending: Pending | null = null;
      switch (inst.id) {
        case 'fortify': {
          const targets = fortifyTargets(s.pieces, 'w');
          pending = { ...base, step: 'target', targets, prompt: 'Choose a piece to fortify' };
          break;
        }
        case 'divine':
          pending = { ...base, step: 'confirm', targets: [], prompt: 'Shield your back rank until the enemy’s turn ends' };
          break;
        case 'freeze':
          pending = { ...base, step: 'confirm', targets: [], prompt: 'Freeze the Dominion — they lose their next move' };
          break;
        case 'firestorm': {
          const t = firestormTargets(s.fen, 'w');
          if (!t.length) return deny('No enemy pawn can be targeted.');
          pending = { ...base, step: 'confirm', targets: t, prompt: 'Rain fire on a random enemy pawn' };
          break;
        }
        case 'ambush':
          pending = { ...base, step: 'target', targets: ambushSquares(s.fen, 'w'), prompt: 'Choose where the sellsword lies in wait' };
          break;
        case 'summon':
          pending = { ...base, step: 'target', targets: summonSquares(s.fen, 'w'), prompt: 'Choose where the spectral knight rises' };
          break;
        case 'ransom': {
          const options = s.sides.w.fallen.filter((f) => !f.temp && ransomSquares(s.fen, 'w', f.type).length > 0);
          if (!s.sides.w.fallen.some((f) => !f.temp)) return deny('None of your pieces have fallen yet.');
          if (!options.length) return deny('No safe square to return a fallen piece.');
          pending = { ...base, step: 'pickFallen', targets: [], fallenOptions: options, prompt: 'Choose who to ransom back' };
          break;
        }
        case 'teleport':
          pending = { ...base, step: 'source', targets: teleportSources(s.fen, 'w'), prompt: 'Choose a piece to teleport' };
          break;
        case 'rally':
          pending = { ...base, step: 'source', targets: rallySources(s.fen, 'w'), prompt: 'Choose a pawn to rally' };
          break;
      }
      if (!pending) return;
      if (pending.step !== 'confirm' && pending.step !== 'pickFallen' && !pending.targets.length) return deny('No legal target for that card right now.');
      play('select');
      set({ pending, selectedId: null, moveTargets: [] });
    },

    cancelCard: () => set({ pending: null, selectedId: null }),

    confirmCard: () => {
      const pd = get().pending;
      if (!pd || pd.step !== 'confirm') return;
      if (pd.card === 'divine' || pd.card === 'freeze' || pd.card === 'firestorm') void playCard('w', pd.uid, { card: pd.card });
    },

    pickFallen: (id) => {
      const s = get();
      const pd = s.pending;
      if (!pd || pd.step !== 'pickFallen') return;
      const rec = s.sides.w.fallen.find((f) => f.id === id);
      if (!rec) return;
      play('select');
      set({
        pending: { ...pd, step: 'dest', fallenId: id, targets: ransomSquares(s.fen, 'w', rec.type), prompt: `Choose where ${rec.short} returns` },
      });
    },

    toggleMute: () => {
      const m = !get().muted;
      setMuted(m);
      set({ muted: m });
    },

    toggleChronicle: (open) => set((s) => ({ chronicleOpen: open ?? !s.chronicleOpen })),

    removeFx: (id) => set((s) => ({ fx: s.fx.filter((f) => f.id !== id) })),
  };
});

