import { AnimatePresence, motion } from 'framer-motion';
import { useGame } from '../store/gameStore';
import { CardView } from './CardView';

export function Announcer() {
  const items = useGame((s) => s.announcements);
  const banners = items.filter((a) => a.kind === 'banner');
  const deaths = items.filter((a) => a.kind === 'death').slice(-2);
  const cards = items.filter((a) => a.kind === 'card').slice(-1);
  const infos = items.filter((a) => a.kind === 'info').slice(-2);
  return (
    <>
      <div className="announce-center">
        <AnimatePresence>
          {banners.slice(-1).map((b) => (
            <motion.div
              key={b.id}
              className={`banner banner-${b.side ?? 'n'} banner-${b.text.toLowerCase().replace(/[^a-z]/g, '')}`}
              initial={{ scale: 2.4, opacity: 0, letterSpacing: '0.6em' }}
              animate={{ scale: 1, opacity: 1, letterSpacing: '0.18em' }}
              exit={{ scale: 0.9, opacity: 0, filter: 'blur(6px)' }}
              transition={{ duration: 0.45, ease: [0.2, 0.9, 0.3, 1.2] }}
            >
              {b.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="announce-card">
        <AnimatePresence>
          {cards.map((c) => (
            <motion.div
              key={c.id}
              className={`card-splash splash-${c.side}`}
              initial={{ scale: 0.3, rotateY: 180, opacity: 0, y: 120 }}
              animate={{ scale: 1, rotateY: 0, opacity: 1, y: 0 }}
              exit={{ scale: 1.6, opacity: 0, filter: 'blur(8px)' }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
            >
              <div className="splash-rays" />
              <div className="splash-who">{c.side === 'w' ? 'Aurelia activates' : 'The Dominion activates'}</div>
              {c.card && <CardView id={c.card} size="splash" tilt={false} />}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="announce-deaths">
        <AnimatePresence>
          {deaths.map((d) => (
            <motion.div
              key={d.id}
              className={`death-line death-${d.side}`}
              initial={{ opacity: 0, y: 20, filter: 'blur(4px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.6 }}
            >
              <div className="death-text">{d.text}</div>
              {d.sub && <div className="death-sub">{d.sub}</div>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="announce-info">
        <AnimatePresence>
          {infos.map((d) => (
            <motion.div key={d.id} className="info-toast" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {d.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
