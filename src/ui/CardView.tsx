import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { CARDS } from '../game/cards';
import type { CardId } from '../game/types';
import { CardIcon } from './Icons';

interface Props {
  id: CardId;
  dimmed?: boolean;
  active?: boolean;
  size?: 'hand' | 'splash';
  onClick?: () => void;
  tilt?: boolean;
}

export function CardView({ id, dimmed, active, size = 'hand', onClick, tilt = true }: Props) {
  const def = CARDS[id];
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [14, -14]), { stiffness: 250, damping: 18 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-16, 16]), { stiffness: 250, damping: 18 });
  const glareX = useTransform(mx, [-0.5, 0.5], ['0%', '100%']);

  return (
    <motion.div
      className={`card card-${def.kind} card-${size} ${dimmed ? 'card-dim' : ''} ${active ? 'card-active' : ''}`}
      style={tilt ? { rotateX: rx, rotateY: ry } : undefined}
      onPointerMove={(e) => {
        if (!tilt) return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      onClick={onClick}
    >
      <div className="card-inner">
        <div className="card-top">
          <div className="card-cost" title="Gold cost">
            {def.cost}
          </div>
          <div className="card-kind">{def.kind === 'magic' ? 'Magic' : 'Command'}</div>
        </div>
        <div className="card-art">
          <CardIcon id={id} />
        </div>
        <div className="card-name">{def.name}</div>
        <div className="card-text">{def.text}</div>
        <div className="card-flavor">{def.flavor}</div>
        {def.usesMove && <div className="card-tag">Uses your move</div>}
      </div>
      {def.kind === 'magic' && <div className="card-shimmer" />}
      <motion.div className="card-glare" style={{ left: glareX }} />
    </motion.div>
  );
}

export function CardBack({ small }: { small?: boolean }) {
  return (
    <div className={`card-back ${small ? 'card-back-small' : ''}`}>
      <div className="card-back-sigil">♛</div>
    </div>
  );
}
