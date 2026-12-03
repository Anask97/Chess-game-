import { AnimatePresence, motion } from 'framer-motion';
import { useGame } from '../store/gameStore';
import { CARDS } from '../game/cards';
import type { FallenRecord } from '../game/types';

const GLYPH: Record<string, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };

const TYPE_LABEL: Record<string, string> = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };

/** Compact piece card for touch screens (floating 3D tooltips are hidden there). */
export function PieceInfo() {
  const piece = useGame((s) => s.pieces.find((p) => p.id === (s.selectedId ?? s.hoveredId)) ?? null);
  return (
    <AnimatePresence>
      {piece && (
        <motion.div key={piece.id} className={`piece-info ${piece.color === 'w' ? 'tip-w' : 'tip-b'}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          <span className="pi-glyph">{GLYPH[piece.type]}</span>
          <div>
            <div className="tip-name">{piece.name}</div>
            <div className="tip-type">
              {piece.temp ? (piece.temp.kind === 'summon' ? 'Conjured Knight' : 'Sellsword') + ` · fades in ${piece.temp.life}` : TYPE_LABEL[piece.type]}
            </div>
            <div className="tip-trait">{piece.trait}</div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TargetPrompt() {
  const pending = useGame((s) => s.pending);
  const cancel = useGame((s) => s.cancelCard);
  const confirm = useGame((s) => s.confirmCard);
  const pick = useGame((s) => s.pickFallen);
  return (
    <AnimatePresence>
      {pending && (
        <motion.div key="prompt" className="target-prompt" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>
          <div className={`tp-card tp-${CARDS[pending.card].kind}`}>{CARDS[pending.card].name}</div>
          <div className="tp-text">{pending.prompt}</div>
          {pending.step === 'pickFallen' && (
            <div className="fallen-pick">
              {pending.fallenOptions?.map((f: FallenRecord) => (
                <button key={f.id} className="fallen-btn" onClick={() => pick(f.id)}>
                  <span className="fb-glyph">{GLYPH[f.type]}</span>
                  <span className="fb-name">{f.name}</span>
                </button>
              ))}
            </div>
          )}
          <div className="tp-actions">
            {pending.step === 'confirm' && (
              <button className="btn btn-gold" onClick={confirm}>
                Play {CARDS[pending.card].name} ({CARDS[pending.card].cost}g)
              </button>
            )}
            <button className="btn btn-ghost" onClick={cancel}>
              Cancel
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FallenList({ list, side }: { list: FallenRecord[]; side: 'w' | 'b' }) {
  const real = list.filter((f) => !f.temp);
  return (
    <div className={`fallen-col fallen-${side}`}>
      <h3>{side === 'w' ? 'Fallen of Aurelia' : 'Fallen of the Dominion'}</h3>
      {real.length === 0 && <div className="muted">None fell.</div>}
      <ul>
        {real.map((f) => (
          <li key={f.id}>
            <span className="fb-glyph">{GLYPH[f.type]}</span>
            <span>
              <b>{f.name}</b>
              <em> — {f.cause}, turn {f.turn}</em>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function VictoryScreen() {
  const phase = useGame((s) => s.phase);
  const result = useGame((s) => s.result);
  const sides = useGame((s) => s.sides);
  const start = useGame((s) => s.startGame);
  return (
    <AnimatePresence>
      {phase === 'over' && result && (
        <motion.div className="victory" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1 }}>
          <motion.div className="victory-card" initial={{ y: 40, scale: 0.95 }} animate={{ y: 0, scale: 1 }} transition={{ delay: 0.3, duration: 0.8 }}>
            <div className="victory-kicker">The war is decided</div>
            <h1 className={`victory-title ${result.winner === 'w' ? 'vt-w' : result.winner === 'b' ? 'vt-b' : ''}`}>
              {result.winner === 'w' ? 'Aurelia Triumphant' : result.winner === 'b' ? 'The Dominion Reigns' : 'A Bitter Stalemate'}
            </h1>
            <div className="victory-reason">
              {result.reason}
              {result.winner === 'w' ? ' — you are victorious.' : result.winner === 'b' ? ' — you have been defeated.' : ''}
            </div>
            <p className="victory-saga">{result.saga}</p>
            <div className="victory-stats">
              <div>
                <b>{sides.w.goldEarned}</b> gold earned · <b>{sides.w.cardsPlayed}</b> cards played · <b>{sides.w.captures}</b> captures
              </div>
              <div className="muted">
                Dominion: {sides.b.goldEarned} gold · {sides.b.cardsPlayed} cards · {sides.b.captures} captures
              </div>
            </div>
            <div className="fallen-grid">
              <FallenList list={sides.w.fallen} side="w" />
              <FallenList list={sides.b.fallen} side="b" />
            </div>
            <button className="btn btn-gold btn-big" onClick={() => start()}>
              New War
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TitleScreen() {
  const phase = useGame((s) => s.phase);
  const start = useGame((s) => s.startGame);
  return (
    <AnimatePresence>
      {phase === 'title' && (
        <motion.div className="title-screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 1.2 } }}>
          <motion.div className="title-block" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3, duration: 1.2 }}>
            <div className="title-kicker">A tale of gold, steel &amp; sorcery</div>
            <h1 className="title-main">Chess Kingdoms</h1>
            <h2 className="title-sub">War of Thrones</h2>
            <p className="title-blurb">
              Lead the golden <b className="gold-t">Kingdom of Aurelia</b> against the iron <b className="crimson-t">Obsidian Dominion</b>. Every soldier
              has a name. Every death is remembered. Earn gold, hoard rare cards, and bend the war with steel and sorcery.
            </p>
            <motion.button className="btn btn-gold btn-big" onClick={() => start()} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
              Begin the War
            </motion.button>
            <div className="title-help">
              <div>
                <b>Move</b> — tap a piece, then a glowing square.
              </div>
              <div>
                <b>Gold</b> — +1 each turn survived, +1 per centre square held, spoils for every capture.
              </div>
              <div>
                <b>Cards</b> — draw one every 3 turns. One card per turn. Magic is rare and costly.
              </div>
              <div>
                <b>Camera</b> — drag to orbit, pinch or scroll to zoom.
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
