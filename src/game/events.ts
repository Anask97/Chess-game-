/**
 * Tiny pub/sub bus. The battle store emits; voices, speech bubbles and
 * animation modules subscribe. Keeps those modules out of the store.
 */
import type { CardId, PieceState, Side, Square } from './types';

export type GameEvent =
  | { type: 'battleStart'; battleId: string | null }
  | { type: 'select'; piece: PieceState }
  | { type: 'move'; piece: PieceState; from: Square; to: Square; capture: boolean; durationMs: number }
  | { type: 'capture'; victim: PieceState; killer: PieceState | null; cause: 'steel' | 'fire'; square: Square }
  | { type: 'check'; attacker: Side }
  | { type: 'card'; side: Side; card: CardId }
  | { type: 'turn'; side: Side }
  | { type: 'aiThinking' }
  | { type: 'gameover'; winner: Side | null; reason: string };

type Handler = (e: GameEvent) => void;
const handlers = new Set<Handler>();

/** Subscribe to every battle event. Returns an unsubscribe function. */
export function onGameEvent(h: Handler): () => void {
  handlers.add(h);
  return () => {
    handlers.delete(h);
  };
}

export function emitGameEvent(e: GameEvent) {
  handlers.forEach((h) => {
    try {
      h(e);
    } catch (err) {
      console.error(err);
    }
  });
}
