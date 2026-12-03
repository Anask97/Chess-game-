import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BattleTheme } from '../../campaign/types';
import { softDot } from '../textures';
import { at, merge, paint, rng } from './geo';
import { useLookKey } from './useLook';

const noRay = () => null;
type G = THREE.BufferGeometry;
interface Built {
  solid: G;
  glow: G | null;
}

/** Ring scatter helper: n points between radii r0..r1, skipping nothing (the stands end at 17). */
function ring(r: () => number, n: number, r0: number, r1: number, fn: (x: number, z: number, i: number) => void) {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = r0 + Math.pow(r(), 0.8) * (r1 - r0);
    fn(Math.cos(a) * d, Math.sin(a) * d, i);
  }
}

function pine(out: G[], x: number, y: number, z: number, s: number, leaf: string, cap?: string) {
  out.push(paint(at(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 1.0 * s, 5), x, y + 0.5 * s, z), '#2a1c12'));
  for (let k = 0; k < 3; k++) {
    out.push(paint(at(new THREE.ConeGeometry((1.0 - k * 0.25) * s, 1.5 * s, 6), x, y + (1.4 + k * 0.95) * s, z, 0, k, 0), leaf));
    if (cap) out.push(paint(at(new THREE.ConeGeometry((0.62 - k * 0.16) * s, 0.8 * s, 6), x, y + (1.82 + k * 0.95) * s, z, 0, k, 0), cap));
  }
}

function arch(out: G[], x: number, y: number, z: number, s: number, yaw: number, broken: boolean, stone = '#8d8d9c') {
  const parts: G[] = [];
  parts.push(at(new THREE.BoxGeometry(0.5, 3.2, 0.5), -1.1, 1.6, 0));
  parts.push(at(new THREE.BoxGeometry(0.5, broken ? 2.2 : 3.2, 0.5), 1.1, broken ? 1.1 : 1.6, 0));
  parts.push(at(new THREE.BoxGeometry(0.7, 0.3, 0.7), -1.1, 0.15, 0));
  parts.push(at(new THREE.BoxGeometry(0.7, 0.3, 0.7), 1.1, 0.15, 0));
  // pointed arch: two leaning ribs meeting at the apex
  parts.push(at(new THREE.BoxGeometry(0.42, 1.9, 0.42), -0.6, 3.85, 0, 0, 0, -0.62));
  if (!broken) parts.push(at(new THREE.BoxGeometry(0.42, 1.9, 0.42), 0.6, 3.85, 0, 0, 0, 0.62));
  parts.push(at(new THREE.ConeGeometry(0.22, 0.7, 4), -1.1, 3.55, 0));
  if (broken) parts.push(at(new THREE.BoxGeometry(0.6, 0.4, 0.5), 1.9, 0.2, 0.5, 0.2, 0.6, 0.3));
  for (const p of parts) out.push(paint(at(p, x, y, z, 0, yaw, 0, s), stone));
}

const FLANKS: [number, number][] = [
  [6.5, 0],
  [-6.5, 0],
];
const DAIS = -0.6;
const GROUND = -2;

const BUILD: Record<BattleTheme, () => Built> = {
  plains() {
    const r = rng(11);
    const s: G[] = [];
    FLANKS.forEach(([x, z]) => {
      // wheat sheaves bound for the quartermaster, and a rack of spare spears
      for (let k = 0; k < 5; k++) s.push(paint(at(new THREE.ConeGeometry(0.2, 0.95, 6), x + (r() - 0.5) * 0.9, DAIS + 0.47, z + (r() - 0.5) * 1.3, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3), k % 2 ? '#e2b84a' : '#c99a30'));
      s.push(paint(at(new THREE.BoxGeometry(0.9, 0.5, 0.6), x, DAIS + 0.25, z + 0.1), '#6a4a2a'));
    });
    ring(r, 420, 17.5, 44, (x, z) => s.push(paint(at(new THREE.ConeGeometry(0.28, 1.0 + r() * 0.5, 4), x, GROUND + 0.5, z), r() < 0.5 ? '#d2a83c' : '#b98e2c')));
    ring(r, 16, 20, 40, (x, z) => {
      s.push(paint(at(new THREE.CylinderGeometry(1.3, 1.5, 1.6, 8), x, GROUND + 0.8, z), '#c9a03a'));
      s.push(paint(at(new THREE.ConeGeometry(1.5, 1.2, 8), x, GROUND + 2.2, z), '#d8b24a'));
    });
    // a windmill watching over the fields
    const wx = -24;
    const wz = -26;
    s.push(paint(at(new THREE.CylinderGeometry(1.6, 2.6, 9, 8), wx, GROUND + 4.5, wz), '#b8a888'));
    s.push(paint(at(new THREE.ConeGeometry(2.1, 2.4, 8), wx, GROUND + 10.2, wz), '#6a2a1c'));
    for (let k = 0; k < 4; k++) s.push(paint(at(new THREE.BoxGeometry(0.9, 7, 0.1), wx + 1.2, GROUND + 8.4, wz + 2.0, 0, 0.6, 0.4 + (k * Math.PI) / 2), '#e8dcc0'));
    return { solid: merge(s), glow: null };
  },
  forest() {
    const r = rng(22);
    const s: G[] = [];
    const g: G[] = [];
    FLANKS.forEach(([x, z]) => {
      s.push(paint(at(new THREE.CylinderGeometry(0.42, 0.55, 0.55, 8), x, DAIS + 0.27, z), '#3a2a1a'));
      s.push(paint(at(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 8), x, DAIS + 0.56, z), '#a08a5a'));
      pine(s, x + 0.2, DAIS, z + 0.75, 0.42, '#1f4a2a');
      pine(s, x - 0.1, DAIS, z - 0.8, 0.5, '#255a34');
      g.push(paint(at(new THREE.SphereGeometry(0.06, 6, 4), x, DAIS + 0.75, z + 0.2), '#9dff8a'));
    });
    ring(r, 150, 17.6, 50, (x, z) => pine(s, x, GROUND, z, 1.1 + r() * 1.6, r() < 0.5 ? '#173d22' : '#1f4a2a'));
    ring(r, 30, 17.5, 40, (x, z) => s.push(paint(at(new THREE.DodecahedronGeometry(0.7 + r(), 0), x, GROUND + 0.2, z, r(), r(), r()), '#4a5648')));
    ring(r, 40, 17.5, 34, (x, z) => g.push(paint(at(new THREE.SphereGeometry(0.07, 5, 4), x, GROUND + 1 + r() * 4, z), '#a8ff90')));
    return { solid: merge(s), glow: merge(g) };
  },
  moor() {
    const r = rng(33);
    const s: G[] = [];
    const g: G[] = [];
    const forge = (x: number, y: number, z: number, k: number, yaw: number) => {
      const ps: G[] = [
        paint(at(new THREE.BoxGeometry(1.2, 1.0, 1.0), 0, 0.5, 0), '#3a3230'),
        paint(at(new THREE.BoxGeometry(0.5, 1.6, 0.5), 0.2, 1.6, -0.15), '#2a2422'),
        paint(at(new THREE.BoxGeometry(0.55, 0.22, 0.3), -0.95, 0.5, 0.2), '#1c1c20'),
        paint(at(new THREE.BoxGeometry(0.22, 0.4, 0.22), -0.95, 0.2, 0.2), '#1c1c20'),
      ];
      ps.forEach((p) => s.push(at(p, x, y, z, 0, yaw, 0, k)));
      g.push(paint(at(at(new THREE.BoxGeometry(0.6, 0.42, 0.06), 0, 0.42, 0.51), x, y, z, 0, yaw, 0, k), '#ff7a1a'));
      g.push(paint(at(at(new THREE.BoxGeometry(0.3, 0.06, 0.3), 0.2, 2.42, -0.15), x, y, z, 0, yaw, 0, k), '#ff5010'));
    };
    forge(6.5, DAIS, 0, 0.8, -Math.PI / 2);
    forge(-6.5, DAIS, 0, 0.8, Math.PI / 2);
    ring(r, 14, 18.5, 34, (x, z) => forge(x, GROUND, z, 2.2 + r() * 1.6, Math.atan2(-x, -z)));
    ring(r, 70, 17.6, 44, (x, z) => {
      const k = 0.8 + r() * 2.2;
      s.push(paint(at(new THREE.DodecahedronGeometry(k, 0), x, GROUND + k * 0.15, z, r(), r(), r(), 1, 0.55, 1), '#1e1a1a'));
      if (r() < 0.6) g.push(paint(at(new THREE.BoxGeometry(k * 0.9, 0.05, 0.12), x, GROUND + k * 0.55, z, 0, r() * 3, 0.2), '#ff5a12'));
    });
    return { solid: merge(s), glow: merge(g) };
  },
  abbey() {
    const r = rng(44);
    const s: G[] = [];
    const g: G[] = [];
    arch(s, 6.6, DAIS, 0, 0.42, Math.PI / 2, true);
    arch(s, -6.6, DAIS, 0, 0.42, Math.PI / 2, false);
    // the nave: a broken double row of arches marching north behind the horde
    for (let k = 0; k < 7; k++) {
      const a = 3.5 + k * 0.4;
      const d = 19.5 + (k % 2) * 4.5;
      arch(s, Math.cos(a) * d, GROUND, Math.sin(a) * d, 2.1 + (k % 3) * 0.4, -a + Math.PI / 2, k % 3 === 1);
    }
    for (let k = 0; k < 6; k++) {
      const a = 0.5 + k * 0.42;
      arch(s, Math.cos(a) * 21, GROUND, Math.sin(a) * 21, 1.6, -a + Math.PI / 2, k % 2 === 0);
    }
    ring(r, 70, 17.6, 34, (x, z) => {
      s.push(paint(at(new THREE.BoxGeometry(0.6, 1.1 + r() * 0.5, 0.18), x, GROUND + 0.5, z, (r() - 0.5) * 0.3, r() * 3, (r() - 0.5) * 0.3), '#77778a'));
    });
    ring(r, 26, 17.6, 30, (x, z) => g.push(paint(at(new THREE.SphereGeometry(0.09, 5, 4), x, GROUND + 0.9 + r() * 2.5, z), '#b8c0ff')));
    return { solid: merge(s), glow: merge(g) };
  },
  snow() {
    const r = rng(55);
    const s: G[] = [];
    const g: G[] = [];
    FLANKS.forEach(([x, z]) => {
      for (let k = 0; k < 6; k++) {
        const h = 0.5 + r() * 1.0;
        s.push(paint(at(new THREE.OctahedronGeometry(0.2 + r() * 0.12, 0), x + (r() - 0.5) * 0.8, DAIS + h * 0.45, z + (r() - 0.5) * 1.3, (r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.5, 1, h * 2.4, 1), k % 2 ? '#bfe6ff' : '#8fc8f0'));
      }
      s.push(paint(at(new THREE.SphereGeometry(0.7, 8, 5), x, DAIS, z, 0, 0, 0, 1, 0.25, 1.3), '#f2f7ff'));
    });
    ring(r, 110, 17.6, 50, (x, z) => pine(s, x, GROUND, z, 1.0 + r() * 1.5, '#27443c', '#eef4ff'));
    ring(r, 26, 17.6, 40, (x, z) => {
      const h = 2 + r() * 5;
      s.push(paint(at(new THREE.ConeGeometry(0.5 + r() * 0.6, h, 5), x, GROUND + h / 2, z, (r() - 0.5) * 0.3, r(), (r() - 0.5) * 0.3), '#a8d8f8'));
    });
    ring(r, 40, 17.3, 40, (x, z) => s.push(paint(at(new THREE.SphereGeometry(1.5 + r() * 2, 8, 5), x, GROUND - 0.1, z, 0, 0, 0, 1, 0.22, 1), '#f4f8ff')));
    // snow lying on the terrace wall
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      s.push(paint(at(new THREE.SphereGeometry(0.75, 6, 4), Math.cos(a) * 15.75, 0.5, Math.sin(a) * 15.75, 0, 0, 0, 1.4, 0.2, 0.8), '#f4f8ff'));
    }
    g.push(paint(at(new THREE.OctahedronGeometry(0.1, 0), 6.5, DAIS + 1.5, 0), '#dff4ff'));
    g.push(paint(at(new THREE.OctahedronGeometry(0.1, 0), -6.5, DAIS + 1.5, 0), '#dff4ff'));
    return { solid: merge(s), glow: merge(g) };
  },
  throne() {
    const r = rng(66);
    const s: G[] = [];
    const g: G[] = [];
    const ob = '#120d12';
    FLANKS.forEach(([x, z]) => {
      for (let k = 0; k < 5; k++) {
        const h = 0.8 + r() * 1.3;
        s.push(paint(at(new THREE.ConeGeometry(0.2 + r() * 0.12, h, 4), x + (r() - 0.5) * 0.7, DAIS + h / 2, z + (r() - 0.5) * 1.3, (r() - 0.5) * 0.35, r() * 3, (r() - 0.5) * 0.35), ob));
      }
      g.push(paint(at(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 8), x, DAIS + 0.03, z, 0, 0, 0, 1, 1, 1.5), '#ff4a10'));
    });
    // the Black Throne itself, vast against the northern sky
    const tz = -31;
    const ty = GROUND;
    s.push(paint(at(new THREE.BoxGeometry(16, 3, 9), 0, ty + 1.5, tz), ob)); // dais
    s.push(paint(at(new THREE.BoxGeometry(9, 4, 6), 0, ty + 5, tz), '#18121a')); // seat
    s.push(paint(at(new THREE.BoxGeometry(9, 20, 1.6), 0, ty + 15, tz - 2.6), ob)); // back
    s.push(paint(at(new THREE.BoxGeometry(1.8, 6, 6), -5.2, ty + 6, tz), ob));
    s.push(paint(at(new THREE.BoxGeometry(1.8, 6, 6), 5.2, ty + 6, tz), ob));
    [-3.6, -1.8, 0, 1.8, 3.6].forEach((x, i) => s.push(paint(at(new THREE.ConeGeometry(0.9, 5 + (2 - Math.abs(i - 2)) * 2.4, 4), x, ty + 27 + (2 - Math.abs(i - 2)) * 1.2, tz - 2.6), ob)));
    g.push(paint(at(new THREE.BoxGeometry(0.35, 15, 0.1), 0, ty + 15, tz - 1.75), '#ff3a0a'));
    g.push(paint(at(new THREE.BoxGeometry(5, 0.35, 0.1), 0, ty + 19, tz - 1.75), '#ff3a0a'));
    g.push(paint(at(new THREE.BoxGeometry(15, 0.25, 0.1), 0, ty + 2.6, tz + 4.55), '#ff5a12'));
    g.push(paint(at(new THREE.OctahedronGeometry(0.7, 0), -1.6, ty + 22.5, tz - 1.7), '#ff2a0a'));
    g.push(paint(at(new THREE.OctahedronGeometry(0.7, 0), 1.6, ty + 22.5, tz - 1.7), '#ff2a0a'));
    // lava cracks radiating across the plain
    for (let k = 0; k < 34; k++) {
      const a = r() * Math.PI * 2;
      let d = 17.2 + r() * 3;
      let ang = a;
      for (let seg = 0; seg < 5; seg++) {
        const len = 2.5 + r() * 3.5;
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        ang = a + (r() - 0.5) * 1.1;
        g.push(paint(at(new THREE.BoxGeometry(len, 0.04, 0.16 + r() * 0.22), x + (Math.cos(ang) * len) / 2, GROUND + 0.04, z + (Math.sin(ang) * len) / 2, 0, -ang, 0), seg % 2 ? '#ff4a0a' : '#ff7a1a'));
        d += len * 0.9;
      }
    }
    ring(r, 60, 17.6, 46, (x, z) => {
      if (Math.abs(x) < 9 && z < -22) return;
      const h = 2 + r() * 7;
      s.push(paint(at(new THREE.ConeGeometry(0.5 + r() * 0.9, h, 4), x, GROUND + h / 2, z, (r() - 0.5) * 0.4, r() * 3, (r() - 0.5) * 0.4), ob));
    });
    return { solid: merge(s), glow: merge(g) };
  },
};

function Snowfall() {
  const N = 700;
  const ref = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const r = rng(909);
    const pos = new Float32Array(N * 3);
    const vel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (r() - 0.5) * 36;
      pos[i * 3 + 1] = r() * 16 - 2;
      pos[i * 3 + 2] = (r() - 0.5) * 36;
      vel[i] = 0.9 + r() * 1.3;
    }
    return { pos, vel };
  }, []);
  const mat = useMemo(() => new THREE.PointsMaterial({ map: softDot(), size: 0.16, color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true }), []);
  useFrame(({ clock }, delta) => {
    const d = Math.min(delta, 0.05);
    const t = clock.elapsedTime;
    for (let i = 0; i < N; i++) {
      data.pos[i * 3 + 1] -= data.vel[i] * d;
      data.pos[i * 3] += (Math.sin(t * 0.6 + i) * 0.4 + 0.5) * d;
      if (data.pos[i * 3 + 1] < -2) data.pos[i * 3 + 1] = 14;
      if (data.pos[i * 3] > 18) data.pos[i * 3] = -18;
    }
    if (ref.current) ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref} material={mat} frustumCulled={false} raycast={noRay}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
      </bufferGeometry>
    </points>
  );
}

/** Set dressing for the current battlefield: one merged mesh plus one unlit glow mesh. */
export function ThemeProps() {
  const key = useLookKey();
  const built = useMemo(() => (key === 'default' ? null : BUILD[key]()), [key]);
  useEffect(
    () => () => {
      built?.solid.dispose();
      built?.glow?.dispose();
    },
    [built],
  );
  const solidMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), []);
  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  useFrame(({ clock }) => {
    // forge fires and lava breathe
    const k = 1.25 + Math.sin(clock.elapsedTime * 2.3) * 0.2 + Math.sin(clock.elapsedTime * 7.1) * 0.08;
    glowMat.color.setScalar(k);
  });
  if (!built) return null;
  return (
    <group>
      <mesh geometry={built.solid} material={solidMat} raycast={noRay} />
      {built.glow && <mesh geometry={built.glow} material={glowMat} raycast={noRay} />}
      {key === 'snow' && <Snowfall />}
    </group>
  );
}
