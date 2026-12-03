import { AnimatePresence, motion } from 'framer-motion';
import { useGame } from '../store/gameStore';
import { BALANCE, CARDS } from '../game/cards';
import { CardBack, CardView } from './CardView';

export function Hand() {
  const hand = useGame((s) => s.sides.w.hand);
  const gold = useGame((s) => s.sides.w.gold);
  const deck = useGame((s) => s.sides.w.deck.length);
  const turnsTaken = useGame((s) => s.sides.w.turnsTaken);
  const pending = useGame((s) => s.pending);
  const turn = useGame((s) => s.turn);
  const busy = useGame((s) => s.busy);
  const played = useGame((s) => s.cardPlayedThisTurn);
  const selectCard = useGame((s) => s.selectCard);
  const drawFlash = useGame((s) => s.drawFlash);
  const n = hand.length;
  const nextDraw = BALANCE.drawEvery - (turnsTaken % BALANCE.drawEvery);
  const canAct = turn === 'w' && !busy && !played;

  return (
    <div className="hand-wrap">
      <motion.div key={drawFlash} className="deck" initial={{ scale: 1.15 }} animate={{ scale: 1 }} title="Your deck">
        <div className="deck-stack">
          <CardBack small />
          <CardBack small />
          <CardBack small />
        </div>
        <div className="deck-info">
          <div>{deck} in deck</div>
          <div className="muted">{n >= BALANCE.handMax ? 'Hand full' : `Draw in ${nextDraw} turn${nextDraw === 1 ? '' : 's'}`}</div>
        </div>
      </motion.div>
      <div className="hand">
        <AnimatePresence>
          {hand.map((c, i) => {
            const mid = (n - 1) / 2;
            const off = i - mid;
            const active = pending?.uid === c.uid;
            const affordable = gold >= CARDS[c.id].cost;
            return (
              <motion.div
                key={c.uid}
                className="hand-slot"
                initial={{ y: 220, opacity: 0, rotate: 0 }}
                animate={{ y: active ? -46 : Math.abs(off) * 8, opacity: 1, rotate: off * 6, zIndex: active ? 10 : i }}
                exit={{ y: -320, opacity: 0, scale: 1.3, transition: { duration: 0.45 } }}
                whileHover={{ y: -38, rotate: 0, scale: 1.08, zIndex: 20 }}
                transition={{ type: 'spring', stiffness: 220, damping: 20 }}
              >
                <CardView id={c.id} dimmed={!affordable || (!canAct && !active)} active={active} onClick={() => selectCard(c.uid)} />
              </motion.div>
            );
          })}
        </AnimatePresence>
        {!n && <div className="hand-empty">Your hand is empty — cards arrive every {BALANCE.drawEvery} turns.</div>}
      </div>
    </div>
  );
}
