import type { SearchResult } from './search';
import { findBestMove } from './search';

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (r: SearchResult | null) => void>();

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; result: SearchResult | null }>) => {
      const cb = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      cb?.(e.data.result);
    };
    worker.onerror = () => {
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

/** Ask the Dominion's war council for a move (runs off the main thread). */
export function requestAiMove(fen: string, protectedSquares: string[], depth = 3, timeMs = 1800, avoidCheck = false): Promise<SearchResult | null> {
  const w = getWorker();
  if (!w) return Promise.resolve(findBestMove(fen, protectedSquares, 2, timeMs, avoidCheck));
  const id = ++seq;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      resolve(findBestMove(fen, protectedSquares, 2, 600, avoidCheck));
    }, timeMs + 4000);
    waiting.set(id, (r) => {
      clearTimeout(timer);
      resolve(r);
    });
    w.postMessage({ id, fen, protectedSquares, depth, timeMs, avoidCheck });
  });
}
