import { Chess, type Move } from 'chess.js';
import type { PieceState, PieceSymbol, Shield, Side, Square } from './types';

export const FILES = 'abcdefgh';

export const ALL_SQUARES: Square[] = (() => {
  const out: Square[] = [];
  for (let r = 8; r >= 1; r--) for (let f = 0; f < 8; f++) out.push((FILES[f] + r) as Square);
  return out;
})();

export const fileIdx = (s: Square) => s.charCodeAt(0) - 97;
export const rankNum = (s: Square) => s.charCodeAt(1) - 48;
export const toSquare = (f: number, r: number) => (FILES[f] + r) as Square;
export const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');
/** Rank counted from a side's own back rank (1 = home rank). */
export const relRank = (s: Square, side: Side) => (side === 'w' ? rankNum(s) : 9 - rankNum(s));

/** World coordinates of a square centre. White sits at +z (near the camera). */
export function squareWorld(s: Square): [number, number] {
  return [fileIdx(s) - 3.5, 4.5 - rankNum(s)];
}

export const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// ---------------------------------------------------------------------------
// FEN helpers
// ---------------------------------------------------------------------------

export interface BoardPiece {
  type: PieceSymbol;
  color: Side;
}
export type BoardMap = Map<Square, BoardPiece>;

export interface ParsedFen {
  board: BoardMap;
  turn: Side;
  castling: string;
  ep: string;
  half: number;
  full: number;
}

export function parseFen(fen: string): ParsedFen {
  const [placement, turn, castling, ep, half, full] = fen.split(' ');
  const board: BoardMap = new Map();
  const rows = placement.split('/');
  for (let i = 0; i < 8; i++) {
    let f = 0;
    for (const ch of rows[i]) {
      if (/\d/.test(ch)) f += parseInt(ch, 10);
      else {
        const color: Side = ch === ch.toUpperCase() ? 'w' : 'b';
        board.set(toSquare(f, 8 - i), { type: ch.toLowerCase() as PieceSymbol, color });
        f++;
      }
    }
  }
  return {
    board,
    turn: turn as Side,
    castling: castling || '-',
    ep: ep || '-',
    half: parseInt(half || '0', 10),
    full: parseInt(full || '1', 10),
  };
}

function castlingFor(board: BoardMap, prev: string): string {
  const has = (sq: Square, t: PieceSymbol, c: Side) => {
    const p = board.get(sq);
    return !!p && p.type === t && p.color === c;
  };
  let out = '';
  if (prev.includes('K') && has('e1', 'k', 'w') && has('h1', 'r', 'w')) out += 'K';
  if (prev.includes('Q') && has('e1', 'k', 'w') && has('a1', 'r', 'w')) out += 'Q';
  if (prev.includes('k') && has('e8', 'k', 'b') && has('h8', 'r', 'b')) out += 'k';
  if (prev.includes('q') && has('e8', 'k', 'b') && has('a8', 'r', 'b')) out += 'q';
  return out || '-';
}

export function composeFen(p: ParsedFen): string {
  const rows: string[] = [];
  for (let r = 8; r >= 1; r--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const pc = p.board.get(toSquare(f, r));
      if (!pc) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += pc.color === 'w' ? pc.type.toUpperCase() : pc.type;
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return [rows.join('/'), p.turn, castlingFor(p.board, p.castling), '-', p.half, p.full].join(' ');
}

/**
 * Produce a new FEN by mutating the board. En passant is always cleared and
 * castling rights are stripped whenever king/rook have left their squares.
 */
export function withBoard(
  fen: string,
  mutate: (b: BoardMap) => void,
  opts: { turn?: Side; moveBy?: Side } = {},
): string {
  const p = parseFen(fen);
  mutate(p.board);
  if (opts.turn) p.turn = opts.turn;
  if (opts.moveBy) {
    // Card that consumes a move: reset halfmove clock, advance fullmove after Black.
    p.half = 0;
    if (opts.moveBy === 'b') p.full += 1;
    p.turn = other(opts.moveBy);
  }
  return composeFen(p);
}

export function safeLoad(fen: string): Chess | null {
  try {
    const p = parseFen(fen);
    for (const [sq, pc] of p.board) {
      if (pc.type === 'p' && (rankNum(sq) === 1 || rankNum(sq) === 8)) return null;
    }
    return new Chess(fen);
  } catch {
    return null;
  }
}

export function kingSquare(c: Chess, color: Side): Square | null {
  const board = c.board();
  for (const row of board) for (const cell of row) if (cell && cell.type === 'k' && cell.color === color) return cell.square;
  return null;
}

// chess.js internal move generator is ~60x faster than the public verbose API.
type Internal = { _moves(o: { legal: boolean }): unknown[] };
export function hasLegalMove(c: Chess): boolean {
  return (c as unknown as Internal)._moves({ legal: true }).length > 0;
}

/** A position reached by a "free" card action: still `side` to move. */
export function validateFree(prevFen: string, nextFen: string, side: Side): boolean {
  const c = safeLoad(nextFen);
  if (!c || c.turn() !== side) return false;
  const enemyK = kingSquare(c, other(side));
  const ownK = kingSquare(c, side);
  if (!enemyK || !ownK) return false;
  // The side NOT to move may never be in check.
  if (c.isAttacked(enemyK, side)) return false;
  const prev = safeLoad(prevFen);
  const wasCheck = prev ? prev.inCheck() : false;
  if (!wasCheck && c.isAttacked(ownK, other(side))) return false;
  return hasLegalMove(c);
}

/** A position reached by a card that consumes `side`'s move: opponent to move. */
export function validateMoveAction(nextFen: string, side: Side): boolean {
  const c = safeLoad(nextFen);
  if (!c || c.turn() !== other(side)) return false;
  const ownK = kingSquare(c, side);
  if (!ownK) return false;
  return !c.isAttacked(ownK, other(side));
}

// ---------------------------------------------------------------------------
// Shields & legal moves
// ---------------------------------------------------------------------------

export function capturedSquareOf(m: Move): Square {
  if (m.flags.includes('e')) return (m.to[0] + m.from[1]) as Square;
  return m.to;
}

/** Squares of `side`'s pieces that are protected during the enemy's turn. */
export function protectedSquares(pieces: PieceState[], shield: Shield, side: Side): Set<Square> {
  const out = new Set<Square>();
  for (const p of pieces) {
    if (p.color !== side || p.dying || p.type === 'k') continue;
    if (shield.fortifyId === p.id) out.add(p.square);
    if (shield.divine && relRank(p.square, side) === 1) out.add(p.square);
  }
  return out;
}

/** Legal moves for the side to move, honouring enemy shields when possible. */
export function shieldedMoves(fen: string, prot: Set<Square>): Move[] {
  const c = new Chess(fen);
  const all = c.moves({ verbose: true });
  if (!prot.size) return all;
  const filtered = all.filter((m) => !(m.captured && prot.has(capturedSquareOf(m))));
  return filtered.length ? filtered : all;
}

// ---------------------------------------------------------------------------
// Card targeting
// ---------------------------------------------------------------------------

function placementSquares(
  fen: string,
  side: Side,
  type: PieceSymbol,
  zone: (s: Square) => boolean,
  requireSafe: boolean,
): Square[] {
  const c = safeLoad(fen);
  if (!c) return [];
  const out: Square[] = [];
  for (const sq of ALL_SQUARES) {
    if (!zone(sq) || c.get(sq)) continue;
    if (type === 'p' && (rankNum(sq) === 1 || rankNum(sq) === 8)) continue;
    if (requireSafe && c.isAttacked(sq, other(side))) continue;
    const next = withBoard(fen, (b) => b.set(sq, { type, color: side }));
    if (validateFree(fen, next, side)) out.push(sq);
  }
  return out;
}

export const ambushSquares = (fen: string, side: Side) =>
  placementSquares(fen, side, 'p', (s) => relRank(s, side) >= 2 && relRank(s, side) <= 4, false);

export const summonSquares = (fen: string, side: Side) =>
  placementSquares(fen, side, 'n', (s) => relRank(s, side) <= 4, false);

export const ransomSquares = (fen: string, side: Side, type: PieceSymbol) =>
  placementSquares(
    fen,
    side,
    type,
    (s) => (type === 'p' ? relRank(s, side) >= 2 && relRank(s, side) <= 3 : relRank(s, side) <= 2),
    true,
  );

export function fortifyTargets(pieces: PieceState[], side: Side): Square[] {
  return pieces.filter((p) => p.color === side && !p.dying && p.type !== 'k').map((p) => p.square);
}

export function firestormTargets(fen: string, side: Side): Square[] {
  const c = safeLoad(fen);
  if (!c) return [];
  const out: Square[] = [];
  for (const sq of ALL_SQUARES) {
    const pc = c.get(sq);
    if (!pc || pc.type !== 'p' || pc.color === side) continue;
    const next = withBoard(fen, (b) => b.delete(sq));
    if (validateFree(fen, next, side)) out.push(sq);
  }
  return out;
}

export function teleportFen(fen: string, side: Side, from: Square, to: Square): string {
  return withBoard(
    fen,
    (b) => {
      const pc = b.get(from)!;
      b.delete(from);
      b.set(to, pc);
    },
    { moveBy: side },
  );
}

export function teleportDestinations(fen: string, side: Side, from: Square): Square[] {
  const c = safeLoad(fen);
  if (!c) return [];
  const pc = c.get(from);
  if (!pc || pc.color !== side) return [];
  const out: Square[] = [];
  for (const sq of ALL_SQUARES) {
    if (c.get(sq)) continue;
    if (pc.type === 'p' && (rankNum(sq) === 1 || rankNum(sq) === 8)) continue;
    if (validateMoveAction(teleportFen(fen, side, from, sq), side)) out.push(sq);
  }
  return out;
}

export function teleportSources(fen: string, side: Side): Square[] {
  const c = safeLoad(fen);
  if (!c) return [];
  return ALL_SQUARES.filter((sq) => {
    const pc = c.get(sq);
    return pc && pc.color === side && teleportDestinations(fen, side, sq).length > 0;
  });
}

export function rallyFen(fen: string, side: Side, from: Square, to: Square): string {
  return withBoard(
    fen,
    (b) => {
      b.delete(from);
      const promote = rankNum(to) === 8 || rankNum(to) === 1;
      b.set(to, { type: promote ? 'q' : 'p', color: side });
    },
    { moveBy: side },
  );
}

export function rallyDestinations(fen: string, side: Side, from: Square): Square[] {
  const c = safeLoad(fen);
  if (!c) return [];
  const pc = c.get(from);
  if (!pc || pc.type !== 'p' || pc.color !== side) return [];
  const dir = side === 'w' ? 1 : -1;
  const normal = relRank(from, side) === 2 ? 2 : 1;
  const max = normal + 2;
  const out: Square[] = [];
  const f = fileIdx(from);
  for (let k = 1; k <= max; k++) {
    const r = rankNum(from) + dir * k;
    if (r < 1 || r > 8) break;
    const sq = toSquare(f, r);
    if (c.get(sq)) break; // path must be clear, no captures
    if (k > normal && validateMoveAction(rallyFen(fen, side, from, sq), side)) out.push(sq);
  }
  return out;
}

export function rallySources(fen: string, side: Side): Square[] {
  const c = safeLoad(fen);
  if (!c) return [];
  return ALL_SQUARES.filter((sq) => {
    const pc = c.get(sq);
    return pc && pc.type === 'p' && pc.color === side && rallyDestinations(fen, side, sq).length > 0;
  });
}

/** A prepositional phrase describing where on the field a square lies. */
export function regionOf(sq: Square, victimSide: Side): string {
  const f = fileIdx(sq);
  const deep = relRank(sq, victimSide) >= 6;
  const home = relRank(sq, victimSide) <= 2;
  if (f <= 2) return deep ? 'deep behind enemy lines on the western flank' : home ? 'before the western gates' : 'on the western flank';
  if (f >= 5) return deep ? 'deep behind enemy lines on the eastern flank' : home ? 'before the eastern gates' : 'on the eastern flank';
  return deep ? 'at the very walls of the enemy keep' : home ? 'at the foot of their own throne' : 'in the heart of the field';
}
