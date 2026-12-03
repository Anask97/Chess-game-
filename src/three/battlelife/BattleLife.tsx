import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { AnimatePresence, motion } from 'framer-motion';
import * as THREE from 'three';
import { useGame } from '../../store/gameStore';
import { shout, speak, stopVoices, voiceStatus } from '../../voice/voice';
import { CROWD_SOUNDS, crowdSamples } from '../../voice/crowd';
import { pieceGeo } from '../pieceGeometry';
import { squareWorld } from '../../game/rules';
import { Armies } from './Armies';
import { ThemeProps } from './ThemeProps';
import { clearBarks, crowdSay, idleTick, say, useBarks, wireDirector, type Bubble } from './director';
import { life, wireLife } from './life';
import './battlelife.css';

// The director and the animation cues listen for battle events for the whole session.
wireLife();
wireDirector();

const _v = new THREE.Vector3();

function SpeechBubble({ b }: { b: Bubble }) {
  const group = useRef<THREE.Group>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const tipOpen = useGame((s) => b.pieceId !== null && (s.selectedId === b.pieceId || s.hoveredId === b.pieceId));
  const h = pieceGeo(b.type).height;
  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    // near the top edge the bubble would be cut off: hang it beside the speaker instead
    _v.copy(g.position).project(state.camera);
    const sy = (1 - _v.y) * 0.5 * state.size.height;
    const side = sy < state.size.height * 0.2 ? (_v.x < 0 ? 'r' : 'l') : 'up';
    const el = anchor.current;
    if (el && el.dataset.side !== side) el.dataset.side = side;
    if (!b.pieceId) return;
    const pieces = useGame.getState().pieces;
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].id !== b.pieceId) continue;
      const [x, z] = squareWorld(pieces[i].square);
      const k = Math.min(1, delta * 7);
      g.position.x += (x - g.position.x) * k;
      g.position.z += (z - g.position.z) * k;
      break;
    }
  });
  return (
    <group ref={group} position={[b.x, h + 0.25, b.z]}>
      <Html zIndexRange={[29, 20]} style={{ pointerEvents: 'none' }}>
        <div ref={anchor} className={`bark-anchor ${tipOpen ? 'bark-raised' : ''}`}>
          <div className={`bark ${b.side === 'w' ? 'bark-w' : 'bark-b'} ${b.loud ? 'bark-loud' : ''}`}>
            <div className="bark-name">{b.speaker}</div>
            <div className="bark-text">{b.text}</div>
          </div>
        </div>
      </Html>
    </group>
  );
}

let renderInfo: () => unknown = () => null;

function Bubbles() {
  const bubbles = useBarks((s) => s.bubbles);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    renderInfo = () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, programs: gl.info.programs?.length ?? 0 });
  }, [gl]);
  const show = useGame((s) => s.phase !== 'title');
  if (!show) return null;
  return (
    <group>
      {bubbles.map((b) => (
        <SpeechBubble key={b.id} b={b} />
      ))}
    </group>
  );
}

/** 3D battle ambience mounted inside the battle canvas: the watching armies, themed terrain and speech bubbles. */
export function BattleLife() {
  return (
    <group>
      <Armies />
      <ThemeProps />
      <Bubbles />
    </group>
  );
}

/** DOM layer for battle speech: a subtitle ticker of what the armies are saying, plus the idle-chatter clock. */
export function BattleBarks() {
  const ticker = useBarks((s) => s.ticker);
  useEffect(() => {
    const iv = setInterval(idleTick, 1000);
    return () => {
      clearInterval(iv);
      clearBarks();
      stopVoices();
    };
  }, []);
  return (
    <div className="bark-ticker" aria-live="polite">
      <AnimatePresence initial={false}>
        {ticker.map((t) => (
          <motion.div
            key={t.id}
            className={`bark-line ${t.side === 'w' ? 'bark-line-w' : 'bark-line-b'}`}
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.5 } }}
            transition={{ duration: 0.25 }}
          >
            <span className="bark-who">{t.speaker}</span>
            <span className="bark-said">{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------- test hooks
declare global {
  interface Window {
    __barks?: unknown;
  }
}
if (typeof window !== 'undefined') {
  window.__barks = {
    /** Pin a speech bubble over a piece: __barks.say('wke1', 'Hold the line!', 60000) */
    say(pieceId: string, text: string, ttl = 8000) {
      const p = useGame.getState().pieces.find((x) => x.id === pieceId);
      return p ? say(p, text, { high: true, ttl }) : false;
    },
    crowd: crowdSay,
    clear: clearBarks,
    state: () => useBarks.getState(),
    shout,
    speak,
    voiceStatus,
    life,
    /** Draw calls / triangles of the last rendered frame. */
    renderInfo: () => renderInfo(),
    crowdSounds: CROWD_SOUNDS,
    /** Peak and RMS of a synthesised army sound, to prove it is not silence. */
    probe(kind: (typeof CROWD_SOUNDS)[number]) {
      const b = crowdSamples(kind);
      let peak = 0;
      let sum = 0;
      for (let i = 0; i < b.length; i++) {
        peak = Math.max(peak, Math.abs(b[i]));
        sum += b[i] * b[i];
      }
      return { seconds: b.length / 22050, peak, rms: Math.sqrt(sum / b.length) };
    },
  };
}
