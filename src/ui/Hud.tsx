import { useEffect, useState } from 'react';
import { AnimatePresence, motion, animate } from 'framer-motion';
import { useGame } from '../store/gameStore';
import { BALANCE } from '../game/cards';
import type { Side } from '../game/types';
import { CardBack } from './CardView';

function GoldCounter({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    const from = shown;
    if (from === value) return;
    setPulse((p) => p + 1);
    const c = animate(from, value, { duration: 0.9, ease: 'easeOut', onUpdate: (v) => setShown(Math.round(v)) });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <motion.div key={pulse} className="gold" initial={{ scale: 1.25 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}>
      <span className="coin" />
      <span className="gold-num">{shown}</span>
    </motion.div>
  );
}

function Floaters({ side }: { side: Side }) {
  const all = useGame((s) => s.floaters);
  const floaters = all.filter((f) => f.side === side);
  return (
    <div className="floaters">
      <AnimatePresence>
        {floaters.map((f) => (
          <motion.div
            key={f.id}
            className={`floater ${f.amount < 0 ? 'neg' : ''}`}
            initial={{ opacity: 0, y: 8, scale: 0.8 }}
            animate={{ opacity: 1, y: -26, scale: 1 }}
            exit={{ opacity: 0, y: -50 }}
            transition={{ duration: 0.7 }}
          >
            <span className="floater-amt">{f.amount > 0 ? `+${f.amount}` : f.amount}</span>
            <span className="floater-lbl">{f.label}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function SidePanel({ side }: { side: Side }) {
  const st = useGame((s) => s.sides[side]);
  const turn = useGame((s) => s.turn);
  const thinking = useGame((s) => s.aiThinking);
  const frozen = useGame((s) => s.frozen[side]);
  const shield = useGame((s) => s.shields[side]);
  const active = turn === side;
  const nextDraw = BALANCE.drawEvery - (st.turnsTaken % BALANCE.drawEvery);
  return (
    <div className={`side-panel side-${side} ${active ? 'active' : ''}`}>
      <div className="side-head">
        <div className="sigil">{side === 'w' ? '☀' : '◉'}</div>
        <div>
          <div className="side-name">{side === 'w' ? 'Kingdom of Aurelia' : 'Obsidian Dominion'}</div>
          <div className="side-sub">
            {side === 'w' ? 'You' : thinking ? <span className="deliberating">Dominion is deliberating<span className="dots" /></span> : 'Enemy'}
          </div>
        </div>
      </div>
      <div className="side-row">
        <GoldCounter value={st.gold} />
        <div className="side-stats">
          <span title="Pieces lost">☠ {st.fallen.filter((f) => !f.temp).length}</span>
          <span title="Cards in deck">🂠 {st.deck.length}</span>
          <span title="Next card draw">↻ {st.hand.length >= BALANCE.handMax ? 'full' : `${nextDraw}t`}</span>
        </div>
      </div>
      {side === 'b' && (
        <div className="enemy-hand">
          {st.hand.map((c) => (
            <CardBack key={c.uid} small />
          ))}
          {!st.hand.length && <span className="muted">No cards</span>}
        </div>
      )}
      <div className="status-tags">
        {frozen && <span className="tag tag-ice">Frozen</span>}
        {shield.divine && <span className="tag tag-gold">Divine Shield</span>}
        {shield.fortifyId && <span className="tag tag-bronze">Fortified</span>}
      </div>
      <Floaters side={side} />
    </div>
  );
}

export function Hud() {
  const turn = useGame((s) => s.turn);
  const busy = useGame((s) => s.busy);
  const thinking = useGame((s) => s.aiThinking);
  const checkSide = useGame((s) => s.checkSide);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const toggleChronicle = useGame((s) => s.toggleChronicle);
  const backToTitle = useGame((s) => s.backToTitle);
  const startGame = useGame((s) => s.startGame);
  const [menu, setMenu] = useState(false);

  let label = 'Your move';
  if (turn === 'b') label = thinking ? 'Dominion is deliberating…' : 'The Dominion acts…';
  else if (busy) label = 'The battle unfolds…';
  if (turn === 'w' && checkSide === 'w' && !busy) label = 'Your king is in check!';

  return (
    <>
      <div className="hud-top">
        <SidePanel side="w" />
        <div className="turn-banner-wrap">
          <motion.div key={label} className={`turn-banner ${turn === 'w' ? 'tb-w' : 'tb-b'} ${checkSide === 'w' && turn === 'w' ? 'tb-check' : ''}`} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
            {label}
          </motion.div>
          <div className="hud-buttons">
            <button className="icon-btn" onClick={toggleMute} title={muted ? 'Unmute' : 'Mute'}>
              {muted ? '🔇' : '🔊'}
            </button>
            <button className="icon-btn chron-btn" onClick={() => toggleChronicle()} title="War Chronicle">
              📜
            </button>
            <button className="icon-btn" onClick={() => setMenu((m) => !m)} title="Menu">
              ☰
            </button>
          </div>
          <AnimatePresence>
            {menu && (
              <motion.div className="menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <button
                  onClick={() => {
                    setMenu(false);
                    startGame();
                  }}
                >
                  New War
                </button>
                <button
                  onClick={() => {
                    setMenu(false);
                    backToTitle();
                  }}
                >
                  Retreat to Title
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <SidePanel side="b" />
      </div>
    </>
  );
}
