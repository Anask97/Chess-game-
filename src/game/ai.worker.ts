/// <reference lib="webworker" />
import { findBestMove } from './search';

interface Req {
  id: number;
  fen: string;
  protectedSquares: string[];
  depth: number;
  timeMs: number;
  avoidCheck?: boolean;
}

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, fen, protectedSquares, depth, timeMs, avoidCheck } = e.data;
  let result = null;
  try {
    result = findBestMove(fen, protectedSquares, depth, timeMs, !!avoidCheck);
  } catch (err) {
    console.error('AI search failed', err);
  }
  (self as unknown as Worker).postMessage({ id, result });
};
