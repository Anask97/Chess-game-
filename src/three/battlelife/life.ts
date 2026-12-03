/**
 * Mutable animation cues shared by the pieces and the spectating armies.
 * Written by game events, read every frame; never React state.
 */
import { onGameEvent } from '../../game/events';
import { squareWorld } from '../../game/rules';
import type { Side } from '../../game/types';
import { useGame } from '../../store/gameStore';

interface ArmyMood {
  /** Cheering: spears pumping, jumping. Decays. */
  excite: number;
  /** Shield-beating rhythm. Decays. */
  beat: number;
  /** Flinch / dismay. Decays. */
  recoil: number;
  /** Victory wave (persists until the next battle). */
  wave: number;
  /** Defeated: heads down (persists). */
  droop: number;
}

const mood = (): ArmyMood => ({ excite: 0, beat: 0, recoil: 0, wave: 0, droop: 0 });

export const life = {
  /** A capturing move in progress. */
  attack: null as { id: string; at: number; dur: number; dx: number; dz: number } | null,
  /** The piece about to be struck. */
  flinch: null as { id: string; at: number; hit: number; dx: number; dz: number } | null,
  /** Friendly pieces hop after a kill. */
  hop: null as { side: Side; at: number } | null,
  over: null as { winner: Side | null; at: number } | null,
  /** Currently selected piece (world position) so neighbours can glance at it. */
  sel: null as { id: string; side: Side; x: number; z: number } | null,
  army: { w: mood(), b: mood() } as Record<Side, ArmyMood>,
};

const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');

export function tickLife(dt: number) {
  for (const s of ['w', 'b'] as const) {
    const m = life.army[s];
    m.excite = Math.max(0, m.excite - dt * 0.42);
    m.beat = Math.max(0, m.beat - dt * 0.4);
    m.recoil = Math.max(0, m.recoil - dt * 0.9);
  }
}

let wired = false;
export function wireLife() {
  if (wired) return;
  wired = true;
  onGameEvent((e) => {
    const now = performance.now();
    switch (e.type) {
      case 'battleStart':
        life.attack = life.flinch = life.hop = life.over = null;
        life.army.w = mood();
        life.army.b = mood();
        life.army.w.excite = 0.9;
        life.army.b.excite = 0.6;
        life.army.b.beat = 1;
        break;
      case 'move': {
        const [fx, fz] = squareWorld(e.from);
        const [tx, tz] = squareWorld(e.to);
        const len = Math.hypot(tx - fx, tz - fz) || 1;
        const dx = (tx - fx) / len;
        const dz = (tz - fz) / len;
        if (e.capture) {
          life.attack = { id: e.piece.id, at: now, dur: e.durationMs, dx, dz };
          const victim = useGame.getState().pieces.find((p) => p.dying);
          if (victim) life.flinch = { id: victim.id, at: now + e.durationMs * 0.35, hit: now + e.durationMs * 0.9, dx, dz };
          life.army[e.piece.color].excite = Math.max(life.army[e.piece.color].excite, 0.35);
        } else {
          life.army[e.piece.color].excite = Math.max(life.army[e.piece.color].excite, 0.1);
        }
        break;
      }
      case 'capture': {
        const winner = e.killer ? e.killer.color : other(e.victim.color);
        life.hop = { side: winner, at: now + 180 };
        life.army[winner].excite = 1;
        life.army[e.victim.color].recoil = 1;
        break;
      }
      case 'check':
        life.army[e.attacker].beat = 1;
        life.army[other(e.attacker)].recoil = Math.max(life.army[other(e.attacker)].recoil, 0.5);
        break;
      case 'card':
        life.army[e.side].excite = Math.max(life.army[e.side].excite, 0.55);
        break;
      case 'gameover':
        life.over = { winner: e.winner, at: now + 500 };
        if (e.winner) {
          life.army[e.winner].wave = 1;
          life.army[e.winner].excite = 1;
          life.army[other(e.winner)].droop = 1;
          life.army[other(e.winner)].recoil = 1;
        }
        break;
      default:
        break;
    }
  });
  useGame.subscribe((s, prev) => {
    if (s.selectedId === prev.selectedId && s.pieces === prev.pieces) return;
    const p = s.selectedId ? s.pieces.find((x) => x.id === s.selectedId) : null;
    if (!p) {
      life.sel = null;
      return;
    }
    const [x, z] = squareWorld(p.square);
    life.sel = { id: p.id, side: p.color, x, z };
  });
}
