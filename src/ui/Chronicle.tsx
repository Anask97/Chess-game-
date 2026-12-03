import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGame } from '../store/gameStore';

const ICON: Record<string, string> = {
  opening: '⚜',
  blood: '🩸',
  death: '✝',
  check: '⚔',
  card: '✦',
  mate: '♛',
  event: '•',
};

export function Chronicle() {
  const entries = useGame((s) => s.chronicle);
  const open = useGame((s) => s.chronicleOpen);
  const toggle = useGame((s) => s.toggleChronicle);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [entries.length]);
  return (
    <div className={`chronicle ${open ? 'open' : ''}`}>
      <div className="chron-head">
        <span>The War Chronicle</span>
        <button className="chron-close" onClick={() => toggle(false)}>
          ✕
        </button>
      </div>
      <div className="chron-body" ref={ref}>
        <AnimatePresence initial={false}>
          {entries.map((e) => (
            <motion.p
              key={e.id}
              className={`chron-line chron-${e.kind} chron-side-${e.side}`}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5 }}
            >
              <span className="chron-icon">{ICON[e.kind]}</span>
              <span className="chron-turn">{e.kind === 'opening' ? '' : `Turn ${e.turn}`}</span>
              {e.text}
            </motion.p>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
