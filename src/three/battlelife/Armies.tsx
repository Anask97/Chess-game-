import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Side } from '../../game/types';
import { bannerTex, stoneTex } from '../textures';
import { at, merge, paint, rng } from './geo';
import { life, tickLife } from './life';
import { useLook } from './useLook';

const noRay = () => null;

interface Slot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  /** Angle around the arena, for the victory wave. */
  theta: number;
  size: number;
  energy: number;
  /** Spear length factor (kneeling front ranks hold theirs low). */
  reach: number;
}

/**
 * Where the hosts stand: guards on the dais around the board, more on the
 * lower step, then four rising terraces. Dominion takes z < 0, Aurelia z > 0.
 */
function buildSlots(side: Side): Slot[] {
  const r = rng(side === 'w' ? 4242 : 9191);
  const sgn = side === 'w' ? 1 : -1;
  const out: Slot[] = [];
  let kneel = false;
  const add = (x: number, y: number, z: number) => {
    const jx = (r() - 0.5) * 0.14;
    const jz = (r() - 0.5) * 0.14;
    const px = x + jx;
    const pz = z + jz;
    out.push({ x: px, y, z: pz, yaw: Math.atan2(px, pz) + (r() - 0.5) * 0.25, phase: r(), theta: Math.atan2(pz, px), size: (0.92 + r() * 0.18) * (kneel ? 0.72 : 1), energy: (0.6 + r() * 0.4) * (kneel ? 0.5 : 1), reach: kneel ? 0.7 : 1 });
  };
  const STEP = 0.74;
  const row = (z: number, half: number, y: number) => {
    for (let x = -half; x <= half + 0.01; x += STEP) add(x, y, z * sgn);
  };
  const col = (x: number, from: number, to: number, y: number) => {
    for (let z = from; z <= to + 0.01; z += STEP) {
      add(x, y, z * sgn);
      add(-x, y, z * sgn);
    }
  };
  // on the dais (y = -0.6)
  if (side === 'w') {
    // Aurelia's front rank kneels so it never hides the player's own back rank
    kneel = true;
    row(6.45, 4.1, -0.6);
    kneel = false;
  } else {
    row(6.05, 4.5, -0.6);
    row(6.85, 3.8, -0.6);
  }
  col(6.05, 1.5, 4.5, -0.6);
  col(6.85, 1.5, 3.8, -0.6);
  // lower step (y = -1.4)
  row(8.45, 3.7, -1.4);
  col(8.45, 0.8, 3.7, -1.4);
  // terraces
  TERRACES.forEach(([rad, y]) => {
    const n = Math.floor((Math.PI * rad) / 0.82);
    for (let i = 0; i < n; i++) {
      const a = 0.07 + ((i + 0.5) / n) * (Math.PI - 0.14);
      add(Math.cos(a) * rad, y, Math.sin(a) * rad * sgn);
    }
  });
  return out;
}

/** [radius, floor height] of each terrace the far ranks stand on. */
const TERRACES: [number, number][] = [
  [11.75, -1.5],
  [12.75, -1.0],
  [13.75, -0.5],
  [14.75, 0.0],
];

function soldierGeo(side: Side) {
  const parts: THREE.BufferGeometry[] = [];
  if (side === 'w') {
    parts.push(paint(at(new THREE.CylinderGeometry(0.12, 0.2, 0.62, 6, 1, true), 0, 0.31, 0), '#e9dcb8')); // surcoat
    parts.push(paint(at(new THREE.CylinderGeometry(0.205, 0.205, 0.07, 6, 1, true), 0, 0.3, 0), '#8a1c1c')); // belt
    parts.push(paint(at(new THREE.BoxGeometry(0.4, 0.13, 0.2), 0, 0.62, 0), '#d9a23c')); // pauldrons
    parts.push(paint(at(new THREE.SphereGeometry(0.125, 6, 4), 0, 0.8, 0), '#f0c05a')); // helm
    parts.push(paint(at(new THREE.ConeGeometry(0.05, 0.2, 4, 1, true), 0, 0.99, 0), '#c2262a')); // plume
    parts.push(paint(at(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 8), -0.2, 0.44, -0.16, Math.PI / 2, 0, 0), '#f3c860')); // round shield
    parts.push(paint(at(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 5), -0.2, 0.44, -0.185, Math.PI / 2, 0, 0), '#fff4d0')); // boss
  } else {
    parts.push(paint(at(new THREE.CylinderGeometry(0.14, 0.22, 0.62, 6, 1, true), 0, 0.31, 0), '#2a2930')); // hauberk
    parts.push(paint(at(new THREE.CylinderGeometry(0.225, 0.225, 0.07, 6, 1, true), 0, 0.3, 0), '#7a1010'));
    parts.push(paint(at(new THREE.BoxGeometry(0.46, 0.14, 0.22), 0, 0.62, 0), '#17161c')); // spiked shoulders
    parts.push(paint(at(new THREE.ConeGeometry(0.05, 0.2, 4), 0.22, 0.75, 0, 0, 0, -0.5), '#3a3a44'));
    parts.push(paint(at(new THREE.ConeGeometry(0.05, 0.2, 4), -0.22, 0.75, 0, 0, 0, 0.5), '#3a3a44'));
    parts.push(paint(at(new THREE.SphereGeometry(0.13, 6, 4), 0, 0.8, 0), '#1c1b22')); // helm
    parts.push(paint(at(new THREE.ConeGeometry(0.035, 0.22, 4), 0.11, 0.95, 0, 0, 0, -0.55), '#b8b0a0')); // horns
    parts.push(paint(at(new THREE.ConeGeometry(0.035, 0.22, 4), -0.11, 0.95, 0, 0, 0, 0.55), '#b8b0a0'));
    parts.push(paint(at(new THREE.BoxGeometry(0.1, 0.03, 0.02), 0, 0.81, -0.125), '#ff2a1a')); // visor slit
    parts.push(paint(at(new THREE.BoxGeometry(0.3, 0.46, 0.04), -0.2, 0.42, -0.17), '#3b0b0b')); // tower shield
    parts.push(paint(at(new THREE.BoxGeometry(0.06, 0.34, 0.05), -0.2, 0.42, -0.19), '#c02020'));
  }
  return merge(parts);
}

function spearGeo(side: Side) {
  return merge([
    paint(at(new THREE.CylinderGeometry(0.016, 0.016, 1.45, 4, 1, true), 0, 0.72, 0), side === 'w' ? '#7a5a34' : '#1a1a1e'),
    paint(at(new THREE.ConeGeometry(0.045, 0.22, 4), 0, 1.55, 0), side === 'w' ? '#f4e6b0' : '#b02a1a'),
    ...(side === 'w' ? [paint(at(new THREE.BoxGeometry(0.16, 0.1, 0.01), 0.09, 1.34, 0), '#c2262a')] : []),
  ]);
}

const _m = new THREE.Matrix4();
const _l = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _lp = new THREE.Vector3();
const _lq = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);
const _le = new THREE.Euler();

function Host({ side }: { side: Side }) {
  const slots = useMemo(() => buildSlots(side), [side]);
  const body = useRef<THREE.InstancedMesh>(null);
  const spear = useRef<THREE.InstancedMesh>(null);
  const bodyGeo = useMemo(() => soldierGeo(side), [side]);
  const spGeo = useMemo(() => spearGeo(side), [side]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: side === 'w' ? 0.45 : 0.3, flatShading: true, side: THREE.DoubleSide }), [side]);
  useEffect(
    () => () => {
      bodyGeo.dispose();
      spGeo.dispose();
      mat.dispose();
    },
    [bodyGeo, spGeo, mat],
  );

  useLayoutEffect(() => {
    const r = rng(77);
    const c = new THREE.Color();
    const b = body.current;
    if (!b) return;
    for (let i = 0; i < slots.length; i++) {
      const k = 0.78 + r() * 0.3;
      c.setRGB(k, k * (0.96 + r() * 0.06), k * (0.94 + r() * 0.08));
      b.setColorAt(i, c);
    }
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
  }, [slots]);

  useFrame(({ clock }, delta) => {
    const b = body.current;
    const sp = spear.current;
    if (!b || !sp) return;
    if (side === 'w') tickLife(Math.min(delta, 0.05));
    const t = clock.elapsedTime;
    const m = life.army[side];
    // the whole host beats shields in unison, a touch faster than a heartbeat
    const beatWave = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.38)), 8) * Math.min(1, m.beat * 3);
    const waveOn = m.wave > 0;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const ph = s.phase * 6.283;
      let jump = m.excite * Math.max(0, Math.sin(t * 8.5 * (0.85 + s.phase * 0.3) + ph)) * 0.26 * s.energy;
      let up = m.excite * s.energy;
      if (waveOn) {
        const w = Math.pow(Math.max(0, Math.sin(t * 3.4 - s.theta * 5)), 3);
        jump = Math.max(jump, w * 0.42);
        up = Math.max(up, w);
      }
      const breath = 1 + Math.sin(t * 1.6 + ph) * 0.014;
      const sway = Math.sin(t * 0.7 + ph * 3) * 0.04 + Math.sin(t * 1.9 + ph) * 0.012;
      // a restless shuffle now and then
      const shuffle = Math.max(0, Math.sin(t * 0.23 + ph * 2) - 0.93) * 3;
      const lean = m.recoil * 0.3 * s.energy - m.droop * 0.3 - beatWave * 0.06 + Math.sin(t * 0.5 + ph) * 0.015;
      _e.set(lean, s.yaw + shuffle * Math.sin(t * 3 + ph) * 0.5 + Math.sin(t * 0.31 + ph) * 0.1, sway);
      _q.setFromEuler(_e);
      const back = m.recoil * 0.12;
      _p.set(s.x + Math.sin(s.yaw) * back, s.y + jump + beatWave * 0.04, s.z + Math.cos(s.yaw) * back);
      _s.set(s.size, s.size * breath * (1 - m.droop * 0.05), s.size);
      _m.compose(_p, _q, _s);
      b.setMatrixAt(i, _m);
      // spear: grounded at the right hand, pumped overhead when cheering, thumped on the beat
      const pump = up * (0.3 + 0.22 * Math.sin(t * 9 * (0.85 + s.phase * 0.3) + ph));
      _lp.set(0.22, Math.max(0, pump) + beatWave * 0.1, -0.04);
      _le.set(-up * 0.3 - m.droop * 0.5 + m.recoil * 0.2, 0, -up * 0.12 + Math.sin(t * 0.9 + ph) * 0.02);
      _lq.setFromEuler(_le);
      _one.set(1, s.reach, 1);
      _l.compose(_lp, _lq, _one);
      _m.multiply(_l);
      sp.setMatrixAt(i, _m);
    }
    b.instanceMatrix.needsUpdate = true;
    sp.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={body} args={[bodyGeo, mat, slots.length]} frustumCulled={false} raycast={noRay} />
      <instancedMesh ref={spear} args={[spGeo, mat, slots.length]} frustumCulled={false} raycast={noRay} />
    </group>
  );
}

/** Standards planted among the far ranks. All cloths share one animated geometry. */
function Standards() {
  const geo = useMemo(() => new THREE.PlaneGeometry(1.0, 1.9, 6, 10), []);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array as Float32Array), [geo]);
  const mats = useMemo(
    () => ({
      w: new THREE.MeshStandardMaterial({ map: bannerTex('w'), side: THREE.DoubleSide, roughness: 0.8, alphaTest: 0.5 }),
      b: new THREE.MeshStandardMaterial({ map: bannerTex('b'), side: THREE.DoubleSide, roughness: 0.8, alphaTest: 0.5 }),
    }),
    [],
  );
  const poleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a4038', metalness: 0.6, roughness: 0.5 }), []);
  const poleGeo = useMemo(() => new THREE.CylinderGeometry(0.04, 0.05, 3.6, 6), []);
  const items = useMemo(() => {
    const out: { side: Side; x: number; y: number; z: number; yaw: number }[] = [];
    for (const side of ['w', 'b'] as const) {
      const sgn = side === 'w' ? 1 : -1;
      [0.32, 0.8, 1.2, 1.94, 2.34, 2.82].forEach((a, i) => {
        const [rad, y] = TERRACES[i % 2 === 0 ? 3 : 1];
        out.push({ side, x: Math.cos(a) * (rad + 0.35), y, z: Math.sin(a) * (rad + 0.35) * sgn, yaw: Math.atan2(Math.cos(a), Math.sin(a) * sgn) });
      });
    }
    return out;
  }, []);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const poles = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const p = poles.current;
    if (!p) return;
    items.forEach((it, i) => {
      _m.makeTranslation(it.x, it.y + 1.8, it.z);
      p.setMatrixAt(i, _m);
    });
    p.instanceMatrix.needsUpdate = true;
  }, [items]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      const k = (x + 0.5) / 1.0;
      pos.setZ(i, Math.sin(x * 3.5 + t * 2.6 + y * 0.9) * 0.13 * k + Math.sin(t * 1.4 + y * 2) * 0.04 * k);
    }
    pos.needsUpdate = true;
    for (let i = 0; i < items.length; i++) {
      const g = groups.current[i];
      if (!g) continue;
      const m = life.army[items[i].side];
      // the standard-bearer shakes the banner when the host cheers
      g.position.y = items[i].y + 2.55 + m.excite * Math.max(0, Math.sin(t * 8 + i)) * 0.3;
      g.rotation.z = Math.sin(t * 6 + i * 2) * 0.12 * m.excite - m.droop * 0.25;
    }
  });
  return (
    <group>
      <instancedMesh ref={poles} args={[poleGeo, poleMat, items.length]} frustumCulled={false} raycast={noRay} />
      {items.map((it, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)} position={[it.x, it.y + 2.55, it.z]} rotation={[0, it.yaw, 0]}>
          <mesh geometry={geo} material={mats[it.side]} position={[0.52, 0, 0]} raycast={noRay} />
        </group>
      ))}
    </group>
  );
}

/** War drums on the top terrace: they pound on the shield-beat and when the host cheers. */
function Drums() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(
    () =>
      merge([
        paint(at(new THREE.CylinderGeometry(0.5, 0.42, 0.55, 12), 0, 0.5, 0), '#5a3a22'),
        paint(at(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 12), 0, 0.79, 0), '#e2d2a8'),
        paint(at(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 12), 0, 0.72, 0), '#8a1c1c'),
        paint(at(new THREE.BoxGeometry(0.9, 0.22, 0.9), 0, 0.11, 0), '#3a2a20'),
      ]),
    [],
  );
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true }), []);
  const items = useMemo(() => {
    const out: { side: Side; x: number; z: number; yaw: number }[] = [];
    for (const side of ['w', 'b'] as const) {
      const sgn = side === 'w' ? 1 : -1;
      [1.0, 1.57, 2.14].forEach((a) => out.push({ side, x: Math.cos(a) * 15.75, z: Math.sin(a) * 15.75 * sgn, yaw: Math.atan2(Math.cos(a), Math.sin(a) * sgn) }));
    }
    return out;
  }, []);
  useFrame(({ clock }) => {
    const r = ref.current;
    if (!r) return;
    const t = clock.elapsedTime;
    items.forEach((it, i) => {
      const m = life.army[it.side];
      const hit = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.38)), 8) * Math.min(1, m.beat * 3 + m.excite);
      // a slow idle heartbeat keeps the drums alive between events
      const idle = Math.pow(Math.max(0, Math.sin(t * Math.PI * 0.8 + (it.side === 'w' ? 0 : 1.5))), 20) * 0.35;
      const k = Math.max(hit, idle);
      _e.set(-0.25, it.yaw, 0);
      _q.setFromEuler(_e);
      _p.set(it.x, 0.5, it.z);
      _s.set(1 + k * 0.1, 1 - k * 0.14, 1 + k * 0.1);
      _m.compose(_p, _q, _s);
      r.setMatrixAt(i, _m);
    });
    r.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} frustumCulled={false} raycast={noRay} />;
}

/** Siege engines looming far behind each host. */
function Siege() {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const r = rng(31337);
    // Dominion siege towers, north
    [-13, -2, 10].forEach((x, i) => {
      const z = -25 - i * 2.5 - r() * 2;
      const h = 9 + r() * 3;
      const dark = '#0d0b10';
      parts.push(paint(at(new THREE.BoxGeometry(3.2, h, 3.2), x, h / 2 - 2, z, 0, r() * 0.5, 0), dark));
      parts.push(paint(at(new THREE.BoxGeometry(3.8, 0.6, 3.8), x, h - 2, z), '#16131a'));
      for (let k = 0; k < 4; k++) parts.push(paint(at(new THREE.ConeGeometry(0.3, 1.6, 4), x + (k % 2 ? 1.5 : -1.5), h - 0.9, z + (k < 2 ? 1.5 : -1.5)), dark));
      parts.push(paint(at(new THREE.BoxGeometry(0.5, 0.9, 0.1), x, h * 0.55 - 2, z + 1.66), '#ff3a12'));
      parts.push(paint(at(new THREE.BoxGeometry(0.5, 0.9, 0.1), x - 0.9, h * 0.3 - 2, z + 1.66), '#ff3a12'));
      parts.push(paint(at(new THREE.CylinderGeometry(0.9, 0.9, 0.5, 8), x - 1.9, -1.2, z + 1, 0, 0, Math.PI / 2), '#16131a'));
      parts.push(paint(at(new THREE.CylinderGeometry(0.9, 0.9, 0.5, 8), x + 1.9, -1.2, z + 1, 0, 0, Math.PI / 2), '#16131a'));
    });
    // Aurelian trebuchets and pavilions, south
    [-11, 3, 13].forEach((x, i) => {
      const z = 24 + i * 2 + r() * 2;
      const wood = '#4a3420';
      parts.push(paint(at(new THREE.BoxGeometry(0.4, 6.5, 0.4), x - 1.2, 1.0, z, 0, 0, -0.32), wood));
      parts.push(paint(at(new THREE.BoxGeometry(0.4, 6.5, 0.4), x + 1.2, 1.0, z, 0, 0, 0.32), wood));
      parts.push(paint(at(new THREE.BoxGeometry(4.6, 0.4, 2.2), x, -1.8, z), wood));
      parts.push(paint(at(new THREE.BoxGeometry(0.3, 9, 0.3), x, 4.2, z - 1.2, 0.95, 0, 0), '#5c4228'));
      parts.push(paint(at(new THREE.BoxGeometry(1.3, 1.5, 1.3), x, 1.2, z + 2.2), '#3a3a40'));
      parts.push(paint(at(new THREE.ConeGeometry(2.2, 3.2, 8), x + 5, -0.4, z + 3), i % 2 ? '#e8dcc0' : '#c9a24a'));
      parts.push(paint(at(new THREE.ConeGeometry(1.7, 2.6, 8), x - 5, -0.7, z + 4), '#e8dcc0'));
    });
    return merge(parts);
  }, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), []);
  return <mesh geometry={geo} material={mat} raycast={noRay} />;
}

/** Stone terraces for the far ranks plus the moat between them and the dais. */
function Stands() {
  const look = useLook();
  const geo = useMemo(() => {
    const pts: THREE.Vector2[] = [new THREE.Vector2(11.2, -2.05)];
    TERRACES.forEach(([rad, y]) => {
      pts.push(new THREE.Vector2(rad - 0.55, y), new THREE.Vector2(rad + 0.45, y));
    });
    pts.push(new THREE.Vector2(15.2, 0.5), new THREE.Vector2(16.3, 0.5), new THREE.Vector2(16.9, -2.05));
    const g = new THREE.LatheGeometry(pts, 56);
    g.computeVertexNormals();
    return g;
  }, []);
  const mat = useMemo(() => {
    const t = stoneTex().clone();
    t.needsUpdate = true;
    t.repeat.set(18, 3);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, flatShading: true });
  }, []);
  const moat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }), []);
  useEffect(() => {
    mat.color.set(look.terrace);
    moat.color.set(look.moat);
    moat.emissive.set(look.moatGlow);
  }, [look, mat, moat]);
  useFrame(({ clock }) => {
    moat.emissiveIntensity = look.moatGlowI * (0.8 + 0.2 * Math.sin(clock.elapsedTime * 1.7));
  });
  return (
    <group>
      <mesh geometry={geo} material={mat} receiveShadow raycast={noRay} />
      <mesh position={[0, -1.96, 0]} rotation={[-Math.PI / 2, 0, 0]} material={moat} raycast={noRay}>
        <ringGeometry args={[9.9, 11.25, 56]} />
      </mesh>
    </group>
  );
}

export function Armies() {
  return (
    <group>
      <Stands />
      <Host side="w" />
      <Host side="b" />
      <Standards />
      <Drums />
      <Siege />
    </group>
  );
}
