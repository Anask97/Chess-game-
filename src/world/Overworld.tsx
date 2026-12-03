import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { useCampaign } from '../campaign/store';
import { W, clamp } from './core';
import { Sim, teleportHero } from './Sim';
import { Sky } from './Sky';
import { Terrain } from './Terrain';
import { Landmarks } from './Landmarks';
import { Hero } from './Hero';
import { Actors } from './Actors';
import { Hud, Labels, Projector } from './Hud';
import './world.css';

declare global {
  interface Window {
    __world?: {
      teleport: (x: number, z: number, heading?: number) => void;
      getHero: () => { x: number; z: number; heading: number; speed: number };
      setTime: (hours: number) => void;
      getTime: () => number;
      /** Make a soldier speak now. */
      bark: () => void;
      /** Draw calls and triangles of the last rendered frame. */
      stats: () => { calls: number; triangles: number };
      state: typeof W;
    };
  }
}

function Lens() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    const portrait = size.width / size.height < 0.9;
    cam.fov = portrait ? 62 : 50;
    cam.updateProjectionMatrix();
    // a taller screen wants a higher, more distant seat so the column does not crowd the view
    if (!W.moved) {
      W.cam.dist = portrait ? 18 : 14.5;
      W.cam.pitch = portrait ? 0.56 : 0.42;
    }
  }, [camera, size.width, size.height]);
  return null;
}

/** The explorable realm: ride the King of Aurelia across the kingdom with his army behind him. */
export function Overworld() {
  const dialogue = useCampaign((s) => s.dialogue);
  const panel = useCampaign((s) => s.panel);
  const prompt = useCampaign((s) => s.prompt);
  const lastReport = useCampaign((s) => s.lastReport);
  // the campaign's first-ride help card is modal too (only present once the real store provides setFlag)
  const helpPending = useCampaign((s) => typeof (s as unknown as { setFlag?: unknown }).setFlag === 'function' && !s.flags?.help_seen);
  const paused = dialogue !== null || (panel !== undefined && panel !== 'none') || prompt !== null || lastReport !== null || helpPending;
  const [touch] = useState(() => typeof window !== 'undefined' && ('ontouchstart' in window || window.matchMedia('(pointer: coarse)').matches));
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    W.paused = paused;
    if (paused) {
      W.input.kx = W.input.kz = W.input.jx = W.input.jz = 0;
      W.input.run = false;
      W.input.target = null;
    }
  }, [paused]);

  useEffect(() => {
    window.__world = {
      teleport: (x, z, heading) => teleportHero(x, z, heading),
      getHero: () => ({ x: W.hero.x, z: W.hero.z, heading: W.hero.heading, speed: W.hero.speed }),
      setTime: (hours) => {
        W.time = ((hours % 24) + 24) % 24;
      },
      getTime: () => W.time,
      stats: () => W.stats?.() ?? { calls: 0, triangles: 0 },
      bark: () => {
        W.forceBark = true;
      },
      state: W,
    };
    return () => {
      delete window.__world;
      W.paused = false;
    };
  }, []);

  // keyboard
  useEffect(() => {
    const down = new Set<string>();
    const sync = () => {
      const k = (...codes: string[]) => (codes.some((c) => down.has(c)) ? 1 : 0);
      W.input.kx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
      W.input.kz = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
      W.input.run = k('ShiftLeft', 'ShiftRight') === 1;
    };
    const onDown = (e: KeyboardEvent) => {
      if (W.paused) return;
      if (e.code.startsWith('Arrow')) e.preventDefault();
      down.add(e.code);
      sync();
    };
    const onUp = (e: KeyboardEvent) => {
      down.delete(e.code);
      sync();
    };
    const clear = () => {
      down.clear();
      sync();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', clear);
      clear();
    };
  }, []);

  // pointer: drag to orbit, pinch / wheel to zoom, tap to ride
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const pts = new Map<number, { x: number; y: number; sx: number; sy: number; t: number; drag: boolean }>();
    let pinch = 0;
    let multi = false;
    const onDown = (e: PointerEvent) => {
      if (W.paused) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), drag: false });
      if (pts.size > 1) {
        multi = true;
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      } else multi = false;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic pointers cannot be captured */
      }
    };
    const onMove = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) W.cam.dist = clamp((W.cam.dist * pinch) / d, 6, 36);
        pinch = d;
        W.cam.lastDrag = W.clock;
        return;
      }
      if (!p.drag && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 7) p.drag = true;
      if (p.drag) {
        W.cam.yaw -= dx * 0.0062;
        W.cam.pitch = clamp(W.cam.pitch + dy * 0.0045, 0.1, 1.3);
        W.cam.lastDrag = W.clock;
      }
    };
    const onUp = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (!p || W.paused) return;
      if (!p.drag && !multi && e.type === 'pointerup' && performance.now() - p.t < 450) W.pick?.(e.clientX, e.clientY);
      if (pts.size === 0) multi = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (W.paused) return;
      e.preventDefault();
      W.cam.dist = clamp(W.cam.dist * Math.exp(e.deltaY * 0.0012), 6, 36);
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  return (
    <div className="overworld">
      <div className="ow-stage" ref={stage}>
        <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 50, near: 0.5, far: 900, position: [0, 12, 96] }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
          <Lens />
          <Sim />
          <Sky />
          <Terrain />
          <Landmarks />
          <Hero />
          <Actors />
          <Projector />
        </Canvas>
      </div>
      <Labels />
      <Hud paused={paused} touch={touch} />
    </div>
  );
}
