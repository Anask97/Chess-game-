/**
 * Minimax (negamax) with alpha-beta pruning and a capture-only quiescence
 * search, running over chess.js. It uses chess.js' internal (non-SAN) move
 * generator which is far faster than the public verbose API.
 */
import { Chess } from 'chess.js';

interface IMove {
  color: 'w' | 'b';
  from: number;
  to: number;
  piece: string;
  captured?: string;
  promotion?: string;
  flags: number;
}
interface Internal {
  _board: ({ type: string; color: 'w' | 'b' } | undefined)[];
  _turn: 'w' | 'b';
  _moves(o: { legal: boolean }): IMove[];
  _makeMove(m: IMove): void;
  _undoMove(): IMove | null;
  _isKingAttacked(c: 'w' | 'b'): boolean;
}

const VAL: Record<string, number> = { p: 100, n: 320, b: 335, r: 500, q: 920, k: 0 };

// Piece-square tables from White's perspective, index 0 = a8 ... 63 = h1.
const PST: Record<string, number[]> = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    60, 60, 60, 60, 60, 60, 60, 60,
    20, 20, 30, 40, 40, 30, 20, 20,
    8, 8, 14, 30, 30, 14, 8, 8,
    2, 2, 6, 24, 24, 6, 2, 2,
    4, -4, -8, 4, 4, -8, -4, 4,
    4, 8, 8, -22, -22, 8, 8, 4,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20,
  ],
};

const MATE = 100000;

/** Static evaluation from White's perspective, in centipawns. */
export function evaluate(c: Chess): number {
  const board = (c as unknown as Internal)._board;
  let score = 0;
  for (let i = 0; i < 128; i++) {
    if (i & 0x88) {
      i += 7;
      continue;
    }
    const pc = board[i];
    if (!pc) continue;
    const row = i >> 4;
    const col = i & 15;
    const idx = pc.color === 'w' ? row * 8 + col : (7 - row) * 8 + col;
    const v = VAL[pc.type] + PST[pc.type][idx];
    score += pc.color === 'w' ? v : -v;
  }
  return score;
}

const sqName = (i: number) => 'abcdefgh'[i & 15] + (8 - (i >> 4));

function orderScore(m: IMove): number {
  let s = 0;
  if (m.captured) s += 10 * VAL[m.captured] - VAL[m.piece] + 10000;
  if (m.promotion) s += 9000;
  return s;
}

class Searcher {
  nodes = 0;
  deadline = 0;
  aborted = false;
  constructor(private c: Chess) {}
  private get i() {
    return this.c as unknown as Internal;
  }

  private sideEval(): number {
    const e = evaluate(this.c);
    return this.i._turn === 'w' ? e : -e;
  }

  quiesce(alpha: number, beta: number, depth: number): number {
    this.nodes++;
    const stand = this.sideEval();
    if (stand >= beta) return beta;
    if (alpha < stand) alpha = stand;
    if (depth <= 0) return alpha;
    const moves = this.i._moves({ legal: true }).filter((m) => m.captured || m.promotion);
    moves.sort((a, b) => orderScore(b) - orderScore(a));
    for (const m of moves) {
      this.i._makeMove(m);
      const score = -this.quiesce(-beta, -alpha, depth - 1);
      this.i._undoMove();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  negamax(depth: number, alpha: number, beta: number, ply: number): number {
    this.nodes++;
    if ((this.nodes & 1023) === 0 && performance.now() > this.deadline) this.aborted = true;
    if (this.aborted) return 0;
    const moves = this.i._moves({ legal: true });
    if (moves.length === 0) {
      return this.i._isKingAttacked(this.i._turn) ? -MATE + ply : 0;
    }
    if (depth <= 0) return this.quiesce(alpha, beta, 4);
    moves.sort((a, b) => orderScore(b) - orderScore(a));
    for (const m of moves) {
      this.i._makeMove(m);
      const score = -this.negamax(depth - 1, -beta, -alpha, ply + 1);
      this.i._undoMove();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  avoidCheck = false;

  root(depth: number, moves: IMove[]): { move: IMove; score: number } | null {
    let best: IMove | null = null;
    let alpha = -Infinity;
    for (const m of moves) {
      this.i._makeMove(m);
      // A small random jitter keeps the Dominion from playing identical games.
      let score = -this.negamax(depth - 1, -Infinity, -alpha + 15, 1) + Math.random() * 14;
      // While the enemy is frozen, a check would shatter the ice: avoid it unless it wins.
      if (this.avoidCheck && score < MATE / 2 && this.i._isKingAttacked(this.i._turn)) score -= 250;
      this.i._undoMove();
      if (this.aborted) return null;
      if (score > alpha) {
        alpha = score;
        best = m;
      }
    }
    return best ? { move: best, score: alpha } : null;
  }
}

export interface SearchResult {
  from: string;
  to: string;
  promotion?: string;
  score: number;
  depth: number;
  nodes: number;
}

/**
 * Find the best move for the side to move. `protectedSquares` are enemy
 * squares that may not be captured this turn (Fortify / Divine Shield).
 */
export function findBestMove(
  fen: string,
  protectedSquares: string[] = [],
  maxDepth = 3,
  timeMs = 1800,
  avoidCheck = false,
): SearchResult | null {
  const c = new Chess(fen);
  const i = c as unknown as Internal;
  let moves = i._moves({ legal: true });
  if (!moves.length) return null;
  if (protectedSquares.length) {
    const prot = new Set(protectedSquares);
    const filtered = moves.filter((m) => {
      if (!m.captured) return true;
      // en passant (flag bit 8): captured pawn sits beside the destination
      const target = m.flags & 8 ? sqName(m.to)[0] + sqName(m.from)[1] : sqName(m.to);
      return !prot.has(target);
    });
    if (filtered.length) moves = filtered;
  }
  const s = new Searcher(c);
  s.avoidCheck = avoidCheck;
  s.deadline = performance.now() + timeMs;
  moves.sort((a, b) => orderScore(b) - orderScore(a));
  let result: { move: IMove; score: number } | null = null;
  let reached = 0;
  for (let d = 1; d <= maxDepth; d++) {
    const r = s.root(d, moves);
    if (!r) break;
    result = r;
    reached = d;
    // principal move first for the next iteration
    moves = [r.move, ...moves.filter((m) => m !== r.move)];
    if (r.score > MATE / 2) break;
  }
  if (!result) return null;
  return {
    from: sqName(result.move.from),
    to: sqName(result.move.to),
    promotion: result.move.promotion,
    score: result.score,
    depth: reached,
    nodes: s.nodes,
  };
}
