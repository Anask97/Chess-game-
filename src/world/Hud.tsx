import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CHESTS, LOCATIONS, NPCS, PATROLS, RIVER, ROADS } from '../campaign/worldData';
import type { LocationStatus, WorldLocation } from '../campaign/types';
import { useCampaign } from '../campaign/store';
import { Biome, LAKE, LOC_BY_ID, W, biomeAt, clamp, groundY, shortName, statusOf } from './core';

// ------------------------------------------------------------------ world-anchored DOM labels

const els = new Map<string, HTMLElement>();
const reg = (key: string) => (el: HTMLElement | null) => {
  if (el) els.set(key, el);
  else els.delete(key);
};

const LABEL_HEIGHT: Record<string, number> = { aurelia: 33, throne: 47, frostgate: 31, abbey: 22, ironmoor: 17, blackwood: 14.5, thornfield: 11.5, millbrook: 13, hollowmere: 8, shrine: 8.5 };
const _v = new THREE.Vector3();

/** Runs inside the canvas: glues the DOM labels to their world positions. */
export function Projector() {
  const { camera, size } = useThree();
  const anchors = useMemo(
    () => ({
      locs: LOCATIONS.map((l) => ({ key: 'loc:' + l.id, x: l.pos[0], z: l.pos[1], y: groundY(l.pos[0], l.pos[1]) + (LABEL_HEIGHT[l.id] ?? 10), far: l.kind === 'village' || l.kind === 'shrine' ? 80 : 125 })),
      npcs: NPCS.map((n) => ({ key: 'npc:' + n.id, x: n.pos[0], z: n.pos[1], y: groundY(n.pos[0], n.pos[1]) + 2.5 })),
    }),
    [],
  );
  const rev = useRef(-1);

  useFrame(() => {
    const place = (el: HTMLElement | undefined, x: number, y: number, z: number, opacity: number, keepOnScreen = false) => {
      if (!el) return;
      if (opacity <= 0.01) {
        if (el.style.display !== 'none') el.style.display = 'none';
        return;
      }
      _v.set(x, y, z).project(camera);
      if (keepOnScreen && _v.z < 1 && _v.z > -1) {
        const mx = Math.max(0, 1 - (Math.min(250, size.width * 0.62) + 20) / size.width);
        _v.x = clamp(_v.x, -mx, mx);
        _v.y = clamp(_v.y, -0.42, 0.62);
      }
      if (_v.z > 1 || _v.z < -1 || Math.abs(_v.x) > 1.25 || Math.abs(_v.y) > 1.25) {
        if (el.style.display !== 'none') el.style.display = 'none';
        return;
      }
      if (el.style.display !== 'block') el.style.display = 'block';
      el.style.transform = `translate3d(${((_v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((-_v.y * 0.5 + 0.5) * size.height).toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = opacity.toFixed(2);
    };
    const h = W.hero;
    for (const a of anchors.locs) {
      const d = Math.hypot(a.x - h.x, a.z - h.z);
      place(els.get(a.key), a.x, a.y, a.z, clamp((a.far - d) / 30, 0, 1));
    }
    for (const a of anchors.npcs) {
      const d = Math.hypot(a.x - h.x, a.z - h.z);
      const el = els.get(a.key);
      place(el, a.x, a.y + Math.sin(W.clock * 3) * 0.08, a.z, clamp((46 - d) / 12, 0, 1));
      if (el) el.classList.toggle('near', d < 14);
    }
    for (let i = 0; i < W.patrols.length; i++) {
      const p = W.patrols[i];
      place(els.get('patrol:' + i), p.x, groundY(p.x, p.z) + 4.9, p.z, p.active && p.alert > 0 && !W.paused ? 1 : 0);
    }
    const changed = rev.current !== W.bubbleRev;
    rev.current = W.bubbleRev;
    for (let i = 0; i < W.bubbles.length; i++) {
      const b = W.bubbles[i];
      const el = els.get('bubble:' + i);
      if (!el) continue;
      if (changed && el.textContent !== b.text) {
        el.textContent = b.text;
        el.classList.toggle('enemy', b.enemy);
      }
      const left = b.until - W.clock;
      const d = Math.hypot(b.x - h.x, b.z - h.z);
      place(el, b.x, b.y, b.z, left > 0 && d < 60 && !W.paused ? clamp(left * 3, 0, 1) : 0, true);
    }
  });
  return null;
}

export function Labels() {
  const locations = useCampaign((s) => s.locations);
  return (
    <div className="ow-labels">
      {LOCATIONS.map((l) => {
        const st = statusOf(locations, l);
        const icon = l.kind === 'capital' ? '♔' : l.kind === 'village' ? '⌂' : l.kind === 'shrine' ? '✦' : st === 'conquered' ? '⚑' : st === 'locked' ? '🔒' : '⚔';
        return (
          <div key={l.id} ref={reg('loc:' + l.id)} className={`ow-label ow-loc ${l.kind} ${l.kind === 'stronghold' ? st : ''}`}>
            <span className="ic">{icon}</span>
            {shortName(l)}
          </div>
        );
      })}
      {NPCS.map((n) => (
        <div key={n.id} ref={reg('npc:' + n.id)} className={`ow-label ow-npc ${n.side}`}>
          <span className="mark">{n.side === 'aurelia' ? '!' : '…'}</span>
          <span className="who">{n.name}</span>
        </div>
      ))}
      {PATROLS.map((p, i) => (
        <div key={p.id} ref={reg('patrol:' + i)} className="ow-label ow-alert">
          !
        </div>
      ))}
      {W.bubbles.map((_, i) => (
        <div key={i} ref={reg('bubble:' + i)} className="ow-label ow-bubble" />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ minimap

const MAP_COLORS: Record<number, string> = {
  [Biome.Farm]: '#7d8f3c', [Biome.Meadow]: '#55783a', [Biome.Forest]: '#2a4424', [Biome.Moor]: '#66665a', [Biome.Ash]: '#40352f',
  [Biome.Snow]: '#cfd8e0', [Biome.Volcanic]: '#1c181e',
};
let mapBg: HTMLCanvasElement | null = null;
function getMapBg() {
  if (mapBg) return mapBg;
  const c = document.createElement('canvas');
  c.width = c.height = 88;
  const g = c.getContext('2d');
  if (g) {
    for (let j = 0; j < 88; j++)
      for (let i = 0; i < 88; i++) {
        g.fillStyle = MAP_COLORS[biomeAt(((i + 0.5) / 88 - 0.5) * 220, ((j + 0.5) / 88 - 0.5) * 220)];
        g.fillRect(i, j, 1, 1);
      }
  }
  mapBg = c;
  return c;
}

function drawMap(cv: HTMLCanvasElement, big: boolean, locations: Record<string, LocationStatus>, opened: string[], scouts: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const css = cv.clientWidth || 130;
  const px = Math.round(css * dpr);
  if (cv.width !== px) cv.width = cv.height = px;
  const g = cv.getContext('2d');
  if (!g) return;
  const k = px / 220;
  const X = (x: number) => (x + 110) * k;
  g.imageSmoothingEnabled = true;
  g.drawImage(getMapBg(), 0, 0, px, px);
  g.fillStyle = 'rgba(20,12,8,0.18)';
  g.fillRect(0, 0, px, px);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // river and lake
  g.strokeStyle = '#4f9ad0';
  g.lineWidth = Math.max(2, 5 * k);
  g.beginPath();
  RIVER.forEach((p, i) => (i ? g.lineTo(X(p[0]), X(p[1])) : g.moveTo(X(p[0]), X(p[1]))));
  g.stroke();
  g.fillStyle = '#4f9ad0';
  g.beginPath();
  g.arc(X(LAKE.x), X(LAKE.z), LAKE.r * k, 0, 7);
  g.fill();
  // roads
  g.strokeStyle = 'rgba(226,200,150,0.85)';
  g.lineWidth = Math.max(1, 1.6 * k);
  for (const r of ROADS) {
    g.beginPath();
    r.forEach((p, i) => (i ? g.lineTo(X(p[0]), X(p[1])) : g.moveTo(X(p[0]), X(p[1]))));
    g.stroke();
  }
  const u = px / 130;
  if (scouts > 0) {
    g.fillStyle = '#ffd24a';
    g.strokeStyle = '#3a2400';
    g.lineWidth = 1;
    for (const c of CHESTS) {
      if (opened.includes(c.id)) continue;
      g.fillRect(X(c.pos[0]) - 2 * u, X(c.pos[1]) - 1.6 * u, 4 * u, 3.2 * u);
      g.strokeRect(X(c.pos[0]) - 2 * u, X(c.pos[1]) - 1.6 * u, 4 * u, 3.2 * u);
    }
  }
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
  for (const l of LOCATIONS) {
    const st = statusOf(locations, l);
    const x = X(l.pos[0]);
    const y = X(l.pos[1]);
    g.lineWidth = Math.max(1, 1.2 * u);
    g.strokeStyle = '#120a06';
    if (l.kind === 'capital') {
      g.fillStyle = '#ffd24a';
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = (i % 2 ? 2.4 : 5.4) * u;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      g.stroke();
    } else if (l.kind === 'stronghold') {
      if (st === 'available') {
        g.strokeStyle = `rgba(255,210,90,${0.35 + pulse * 0.6})`;
        g.lineWidth = 1.6 * u;
        g.beginPath();
        g.arc(x, y, (5.5 + pulse * 2.5) * u, 0, 7);
        g.stroke();
        g.strokeStyle = '#120a06';
        g.lineWidth = Math.max(1, 1.2 * u);
      }
      g.fillStyle = st === 'conquered' ? '#ffd24a' : st === 'available' ? '#e0281c' : '#5c5560';
      const s = (l.id === 'throne' ? 4.4 : 3.4) * u;
      g.beginPath();
      g.rect(x - s, y - s, s * 2, s * 2);
      g.fill();
      g.stroke();
      // rook crenels
      g.fillStyle = '#120a06';
      g.fillRect(x - s * 0.45, y - s, s * 0.3, s * 0.6);
      g.fillRect(x + s * 0.15, y - s, s * 0.3, s * 0.6);
    } else {
      g.fillStyle = l.kind === 'shrine' ? '#fff3b0' : '#e9d9b0';
      g.beginPath();
      if (l.kind === 'shrine') {
        g.moveTo(x, y - 3.6 * u);
        g.lineTo(x + 3 * u, y);
        g.lineTo(x, y + 3.6 * u);
        g.lineTo(x - 3 * u, y);
        g.closePath();
      } else g.arc(x, y, 2.6 * u, 0, 7);
      g.fill();
      g.stroke();
    }
    if (big) {
      g.font = `700 ${Math.round(clamp(css * 0.03, 9, 13) * dpr)}px Cinzel, Georgia, serif`;
      g.textAlign = 'center';
      g.lineWidth = 3 * dpr;
      g.strokeStyle = 'rgba(10,6,4,0.9)';
      g.strokeText(shortName(l), x, y + 9 * u * 0.5 + 10 * dpr);
      g.fillStyle = st === 'locked' ? '#b9b0a4' : '#ffe9b8';
      g.fillText(shortName(l), x, y + 9 * u * 0.5 + 10 * dpr);
    }
  }
  for (const p of W.patrols) {
    if (!p.active) continue;
    g.fillStyle = p.alert ? '#ff5a3a' : '#c81e1e';
    g.strokeStyle = '#120a06';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(X(p.x), X(p.z), (p.alert ? 3 + pulse : 2.4) * u, 0, 7);
    g.fill();
    g.stroke();
  }
  if (W.input.target) {
    g.strokeStyle = '#ffe9a0';
    g.lineWidth = 1.2 * u;
    g.beginPath();
    g.arc(X(W.input.target.x), X(W.input.target.z), 2.4 * u, 0, 7);
    g.stroke();
  }
  // hero arrow
  const h = W.hero;
  g.save();
  g.translate(X(h.x), X(h.z));
  g.rotate(Math.PI - h.heading);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#1a0f00';
  g.lineWidth = Math.max(1, 1.3 * u);
  g.beginPath();
  g.moveTo(0, -6.5 * u);
  g.lineTo(4.4 * u, 4.6 * u);
  g.lineTo(0, 2.2 * u);
  g.lineTo(-4.4 * u, 4.6 * u);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

// ------------------------------------------------------------------ HUD

function lockHint(l: WorldLocation, locations: Record<string, LocationStatus>) {
  const missing = (l.requires ?? []).map((id) => LOC_BY_ID[id]).filter((r) => r && statusOf(locations, r) !== 'conquered');
  if (missing.length === 0) return 'Locked. The way is not yet open';
  return 'Locked. Conquer ' + missing.map(shortName).join(' and ') + ' first';
}

function describe(near: string, locations: Record<string, LocationStatus>): { text: string; sub: string; disabled: boolean; act: () => void } | null {
  if (!near) return null;
  const id = near.slice(4);
  if (near.startsWith('npc:')) {
    const n = NPCS.find((x) => x.id === id);
    if (!n) return null;
    return { text: `💬 Talk to ${n.name}`, sub: n.role, disabled: false, act: () => useCampaign.getState().talkTo(id) };
  }
  const l = LOC_BY_ID[id];
  if (!l) return null;
  const name = shortName(l);
  const act = () => useCampaign.getState().interactLocation(id);
  if (l.kind === 'capital') return { text: `🏰 Enter ${name}`, sub: 'Recruit, resupply, honour the fallen', disabled: false, act };
  if (l.kind === 'village') return { text: `🏠 Visit ${name}`, sub: l.blurb, disabled: false, act };
  if (l.kind === 'shrine') return { text: '✦ Pray at the Shrine', sub: 'Seek the blessing of the Dawn', disabled: false, act };
  const st = statusOf(locations, l);
  if (st === 'conquered') return { text: `⚑ Enter ${name}`, sub: 'Held for Aurelia', disabled: false, act };
  if (st === 'locked') return { text: `🔒 ${name}`, sub: lockHint(l, locations), disabled: true, act: () => {} };
  return { text: `⚔ Attack ${name}`, sub: l.blurb, disabled: false, act };
}

const PARTS: [number, string][] = [[5, 'Night'], [7.5, 'Dawn'], [11, 'Morning'], [14, 'Midday'], [17.5, 'Afternoon'], [20, 'Dusk'], [24, 'Night']];

export function Hud({ paused, touch }: { paused: boolean; touch: boolean }) {
  const locations = useCampaign((s) => s.locations);
  const opened = useCampaign((s) => s.openedChests);
  const upgrades = useCampaign((s) => s.upgrades);
  const scouts = upgrades?.scouts ?? 0;
  const [near, setNear] = useState('');
  const [big, setBig] = useState(false);
  const [hint, setHint] = useState(true);
  const [running, setRunning] = useState(false);
  const [goal, setGoal] = useState<{ name: string; dist: number } | null>(null);
  const [clock, setClock] = useState({ label: 'Morning', time: '09:30', night: false });
  const mapRef = useRef<HTMLCanvasElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const live = useRef({ locations, opened, scouts, big, paused });
  live.current = { locations, opened, scouts, big, paused };

  useEffect(() => {
    const tick = () => {
      const L = live.current;
      setNear(L.paused ? '' : W.near);
      if (W.moved) setHint(false);
      if (mapRef.current) drawMap(mapRef.current, L.big, L.locations, L.opened, L.scouts);
      // nearest stronghold that can be attacked
      let best: WorldLocation | null = null;
      let bd = 1e9;
      for (const l of LOCATIONS) {
        if (l.kind !== 'stronghold' || statusOf(L.locations, l) !== 'available') continue;
        const d = Math.hypot(l.pos[0] - W.hero.x, l.pos[1] - W.hero.z);
        if (d < bd) {
          bd = d;
          best = l;
        }
      }
      if (best) {
        const name = shortName(best);
        const dist = Math.round(bd / 5) * 5;
        setGoal((g) => (g && g.name === name && g.dist === dist ? g : { name, dist }));
        if (arrowRef.current) {
          const dx = best.pos[0] - W.hero.x;
          const dz = best.pos[1] - W.hero.z;
          const yaw = W.cam.yaw;
          const fwd = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
          const right = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
          arrowRef.current.style.transform = `rotate(${Math.atan2(right, fwd).toFixed(3)}rad)`;
        }
      } else setGoal((g) => (g ? null : g));
      const hrs = W.time;
      const label = PARTS.find((p) => hrs < p[0])?.[1] ?? 'Night';
      const mm = Math.floor(((hrs % 1) * 60) / 10) * 10;
      const time = `${String(Math.floor(hrs)).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      const night = hrs < 5.6 || hrs > 19.2;
      setClock((c) => (c.time === time && c.label === label ? c : { label, time, night }));
    };
    tick();
    const id = window.setInterval(tick, 140);
    return () => window.clearInterval(id);
  }, []);

  const prompt = useMemo(() => describe(near, locations), [near, locations]);
  const promptRef = useRef(prompt);
  promptRef.current = prompt;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') {
        const p = promptRef.current;
        if (p && !p.disabled && !live.current.paused) {
          e.preventDefault();
          p.act();
        }
      } else if (e.code === 'KeyM') setBig((b) => !b);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // virtual joystick
  const stick = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const joy = useRef({ id: -1, cx: 0, cy: 0 });
  const moveJoy = (e: React.PointerEvent) => {
    if (joy.current.id !== e.pointerId) return;
    const max = 44;
    let dx = e.clientX - joy.current.cx;
    let dy = e.clientY - joy.current.cy;
    const d = Math.hypot(dx, dy);
    if (d > max) {
      dx = (dx / d) * max;
      dy = (dy / d) * max;
    }
    W.input.jx = dx / max;
    W.input.jz = -dy / max;
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const endJoy = (e: React.PointerEvent) => {
    if (joy.current.id !== e.pointerId) return;
    joy.current.id = -1;
    W.input.jx = W.input.jz = 0;
    if (knob.current) knob.current.style.transform = 'translate(0px, 0px)';
  };
  useEffect(() => {
    if (paused) {
      joy.current.id = -1;
      W.input.jx = W.input.jz = 0;
      if (knob.current) knob.current.style.transform = 'translate(0px, 0px)';
    }
  }, [paused]);
  useEffect(
    () => () => {
      W.input.runToggle = false;
    },
    [],
  );

  return (
    <div className={`ow-hud${paused ? ' paused' : ''}`}>
      <div className="ow-topright">
        <div className={`ow-map${big ? ' big' : ''}`} onClick={() => setBig((b) => !b)} role="button" aria-label="Map of the realm">
          <canvas ref={mapRef} />
          <span className="ow-map-n">N</span>
        </div>
        {!big && (
          <>
            <div className="ow-clock">
              <span className={`ow-orb${clock.night ? ' moon' : ''}`} />
              <span className="lbl">{clock.label}</span>
              <span className="tm">{clock.time}</span>
            </div>
            {goal && (
              <div className="ow-goal">
                <div className="ow-arrow" ref={arrowRef}>
                  ▲
                </div>
                <div className="txt">
                  <b>{goal.name}</b>
                  <span>{goal.dist < 10 ? 'You have arrived' : `${goal.dist} paces`}</span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {prompt && !paused && (
        <button className={`ow-prompt btn ${prompt.disabled ? 'locked' : 'btn-gold'}`} disabled={prompt.disabled} onClick={prompt.act}>
          <span className="main">{prompt.text}</span>
          <span className="sub">{prompt.sub}</span>
          {!touch && !prompt.disabled && <kbd>E</kbd>}
        </button>
      )}

      <div className={`ow-hint${hint && !paused ? '' : ' gone'}`}>
        {touch ? (
          <>Steer with the stick · Tap the ground to ride there · Drag to look around</>
        ) : (
          <>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> ride · <kbd>Shift</kbd> gallop · Click the ground to ride there · Drag to look · <kbd>E</kbd> interact
          </>
        )}
      </div>

      {touch && (
        <>
          <div
            className="ow-stick"
            ref={stick}
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              joy.current = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                /* synthetic pointers cannot be captured */
              }
              moveJoy(e);
            }}
            onPointerMove={moveJoy}
            onPointerUp={endJoy}
            onPointerCancel={endJoy}
          >
            <div className="ow-knob" ref={knob} />
          </div>
          <button
            className={`ow-run${running ? ' on' : ''}`}
            onClick={() => {
              W.input.runToggle = !W.input.runToggle;
              setRunning(W.input.runToggle);
            }}
          >
            <span>♞</span>
            Gallop
          </button>
        </>
      )}
    </div>
  );
}
