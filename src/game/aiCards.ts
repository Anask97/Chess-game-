/** Heuristics for when (and how) the Obsidian Dominion spends its cards. */
import { Chess } from 'chess.js';
import { CARDS } from './cards';
import { evaluate } from './search';
import {
  ALL_SQUARES,
  PIECE_VALUE,
  ambushSquares,
  firestormTargets,
  rallyDestinations,
  rallySources,
  ransomSquares,
  relRank,
  safeLoad,
  summonSquares,
  teleportFen,
  withBoard,
  other,
} from './rules';
import type { CardAction, CardInstance, FallenRecord, PieceState, PieceSymbol, Side, Square } from './types';

export interface AiSnapshot {
  fen: string;
  pieces: PieceState[];
  hand: CardInstance[];
  gold: number;
  fallen: FallenRecord[];
  cardPlayedThisTurn: boolean;
}

interface Candidate {
  uid: string;
  action: CardAction;
  priority: number;
}

function hanging(c: Chess, side: Side): { sq: Square; value: number }[] {
  const out: { sq: Square; value: number }[] = [];
  for (const sq of ALL_SQUARES) {
    const pc = c.get(sq);
    if (!pc || pc.color !== side || pc.type === 'k') continue;
    if (!c.isAttacked(sq, other(side))) continue;
    const value = PIECE_VALUE[pc.type];
    const defended = c.isAttacked(sq, side);
    const attackers = c.attackers(sq, other(side));
    const cheapest = Math.min(...attackers.map((a) => PIECE_VALUE[c.get(a)!.type] || 100));
    if (!defended || cheapest < value) out.push({ sq, value });
  }
  return out.sort((a, b) => b.value - a.value);
}

/** Score a placement for black: evaluation plus safety. Higher is better for Black. */
function placementScore(fen: string, sq: Square, type: PieceSymbol): number {
  const next = withBoard(fen, (b) => b.set(sq, { type, color: 'b' }));
  const c = safeLoad(next);
  if (!c) return -Infinity;
  let score = -evaluate(c);
  const attacked = c.isAttacked(sq, 'w');
  const defended = c.isAttacked(sq, 'b');
  if (attacked && !defended) score -= PIECE_VALUE[type] * 100;
  else if (attacked) score -= PIECE_VALUE[type] * 30;
  // reward pressure on valuable white pieces
  for (const s of ALL_SQUARES) {
    const pc = c.get(s);
    if (pc && pc.color === 'w' && c.attackers(s, 'b').includes(sq)) score += PIECE_VALUE[pc.type] * 18 + (pc.type === 'k' ? 60 : 0);
  }
  return score + Math.random() * 10;
}

export function chooseAiCard(s: AiSnapshot): { uid: string; action: CardAction } | null {
  if (s.cardPlayedThisTurn) return null;
  const c = safeLoad(s.fen);
  if (!c || c.turn() !== 'b' || c.inCheck()) return null;
  const affordable = s.hand.filter((ci) => CARDS[ci.id].cost <= s.gold);
  if (!affordable.length) return null;

  const adv = -evaluate(c); // >0 means the Dominion is ahead
  const myHanging = hanging(c, 'b');
  const cands: Candidate[] = [];

  for (const ci of affordable) {
    switch (ci.id) {
      case 'fortify': {
        const h = myHanging[0];
        if (h && (h.value >= 5 || (h.value >= 3 && myHanging.length > 1))) {
          const p = s.pieces.find((x) => x.square === h.sq && !x.dying);
          if (p) cands.push({ uid: ci.uid, action: { card: 'fortify', pieceId: p.id }, priority: 2 + h.value * 0.6 });
        }
        break;
      }
      case 'divine': {
        const back = myHanging.filter((h) => relRank(h.sq, 'b') === 1);
        const total = back.reduce((a, b) => a + b.value, 0);
        if (back.length >= 2 || total >= 5) cands.push({ uid: ci.uid, action: { card: 'divine' }, priority: 3 + total * 0.4 });
        break;
      }
      case 'freeze': {
        const threat = myHanging.reduce((a, b) => a + b.value, 0);
        let pr = 2;
        if (threat >= 3) pr = 4 + threat * 0.3;
        else if (adv > 200) pr = 4;
        cands.push({ uid: ci.uid, action: { card: 'freeze' }, priority: pr });
        break;
      }
      case 'firestorm': {
        const t = firestormTargets(s.fen, 'b');
        if (!t.length) break;
        const advanced = t.filter((sq) => relRank(sq, 'w') >= 5).length;
        cands.push({ uid: ci.uid, action: { card: 'firestorm' }, priority: 2.5 + advanced * 1.2 });
        break;
      }
      case 'summon':
      case 'ambush': {
        const type: PieceSymbol = ci.id === 'summon' ? 'n' : 'p';
        const squares = ci.id === 'summon' ? summonSquares(s.fen, 'b') : ambushSquares(s.fen, 'b');
        if (!squares.length) break;
        let best = squares[0];
        let bestScore = -Infinity;
        for (const sq of squares) {
          const sc = placementScore(s.fen, sq, type);
          if (sc > bestScore) {
            bestScore = sc;
            best = sq;
          }
        }
        const gain = bestScore - adv;
        const pr = (ci.id === 'summon' ? 3 : 2) + (adv < -200 ? 1.5 : 0) + Math.max(0, gain / 150);
        cands.push({ uid: ci.uid, action: { card: ci.id, square: best }, priority: pr });
        break;
      }
      case 'ransom': {
        const options = s.fallen.filter((f) => !f.temp).sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type]);
        for (const f of options) {
          const squares = ransomSquares(s.fen, 'b', f.type);
          if (!squares.length) continue;
          let best = squares[0];
          let bestScore = -Infinity;
          for (const sq of squares) {
            const sc = placementScore(s.fen, sq, f.type);
            if (sc > bestScore) {
              bestScore = sc;
              best = sq;
            }
          }
          cands.push({
            uid: ci.uid,
            action: { card: 'ransom', fallenId: f.id, square: best },
            priority: 1 + PIECE_VALUE[f.type] * 0.7 + (adv < 0 ? 1.5 : 0),
          });
          break;
        }
        break;
      }
      case 'teleport': {
        let found: Candidate | null = null;
        for (const p of s.pieces) {
          if (p.color !== 'b' || p.dying || p.type === 'k') continue;
          for (const sq of ALL_SQUARES) {
            if (c.get(sq)) continue;
            if (p.type === 'p' && (sq[1] === '1' || sq[1] === '8')) continue;
            const next = teleportFen(s.fen, 'b', p.square, sq);
            const c2 = safeLoad(next);
            if (!c2) continue;
            const wk = ALL_SQUARES.find((x) => {
              const q = c2.get(x);
              return q && q.type === 'k' && q.color === 'b';
            });
            if (!wk || c2.isAttacked(wk, 'w')) continue;
            if (c2.inCheck() && c2.isCheckmate()) {
              found = { uid: ci.uid, action: { card: 'teleport', pieceId: p.id, square: sq }, priority: 100 };
              break;
            }
            if (c2.isAttacked(sq, 'w')) continue;
            // fork detection: attacks two valuable targets from a safe square
            let hits = 0;
            let value = 0;
            for (const t of ALL_SQUARES) {
              const q = c2.get(t);
              if (!q || q.color !== 'w') continue;
              if (!c2.attackers(t, 'b').includes(sq)) continue;
              const v = q.type === 'k' ? 10 : PIECE_VALUE[q.type];
              if (v > PIECE_VALUE[p.type] || !c2.isAttacked(t, 'w')) {
                hits++;
                value += v;
              }
            }
            if (hits >= 2 && (!found || found.priority < 4 + value * 0.2)) {
              found = { uid: ci.uid, action: { card: 'teleport', pieceId: p.id, square: sq }, priority: 4 + value * 0.2 };
            }
          }
          if (found && found.priority >= 100) break;
        }
        if (found) cands.push(found);
        break;
      }
      case 'rally': {
        for (const from of rallySources(s.fen, 'b')) {
          const dests = rallyDestinations(s.fen, 'b', from);
          const far = dests[dests.length - 1];
          if (!far) continue;
          const rr = relRank(far, 'b');
          const c2 = safeLoad(teleportFen(s.fen, 'b', from, far));
          const safe = c2 ? !c2.isAttacked(far, 'w') : false;
          if (rr === 8) cands.push({ uid: ci.uid, action: { card: 'rally', pieceId: s.pieces.find((p) => p.square === from)!.id, square: far }, priority: 9 });
          else if (rr >= 6 && safe) cands.push({ uid: ci.uid, action: { card: 'rally', pieceId: s.pieces.find((p) => p.square === from)!.id, square: far }, priority: 3.5 });
        }
        break;
      }
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.priority - a.priority);
  const best = cands[0];
  const chance = best.priority >= 6 ? 0.95 : best.priority >= 4 ? 0.7 : best.priority >= 3 ? 0.4 : 0.18;
  if (Math.random() > chance) return null;
  return { uid: best.uid, action: best.action };
}
