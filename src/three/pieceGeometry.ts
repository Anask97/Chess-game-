/** Stylised low-poly chess pieces built from lathe/extrude primitives. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PieceSymbol } from '../game/types';

const V = (r: number, y: number) => new THREE.Vector2(r, y);
const SEG = 28;

function arc(cx: number, cy: number, r: number, a0: number, a1: number, steps = 8) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push(V(Math.max(0.0001, cx + Math.cos(a) * r), cy + Math.sin(a) * r));
  }
  return pts;
}

const BASE = [V(0.0001, 0), V(0.36, 0), V(0.375, 0.03), V(0.37, 0.07), V(0.33, 0.095), V(0.335, 0.125), V(0.29, 0.15)];

function lathe(pts: THREE.Vector2[]) {
  const g = new THREE.LatheGeometry(pts, SEG);
  g.computeVertexNormals();
  return g;
}

function prep(g: THREE.BufferGeometry) {
  // mergeGeometries needs identical attribute sets
  const ng = g.index ? g.toNonIndexed() : g;
  if (!ng.getAttribute('uv')) {
    ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((ng.getAttribute('position').count) * 2), 2));
  }
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'uv'].includes(k)) ng.deleteAttribute(k);
  return ng;
}

function merge(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts.map(prep), false)!;
  g.computeBoundingBox();
  return g;
}

function torus(r: number, tube: number, y: number) {
  const t = new THREE.TorusGeometry(r, tube, 8, SEG);
  t.rotateX(Math.PI / 2);
  t.translate(0, y, 0);
  return t;
}

export interface PieceGeo {
  body: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  height: number;
}

function pawn(): PieceGeo {
  const body = lathe([...BASE, V(0.2, 0.2), V(0.14, 0.36), V(0.115, 0.44), V(0.185, 0.47), V(0.19, 0.5), V(0.1, 0.53), ...arc(0, 0.64, 0.135, -Math.PI / 2 + 0.5, Math.PI / 2)]);
  const trim = merge([torus(0.3, 0.025, 0.15), torus(0.185, 0.022, 0.485)]);
  return { body, trim, height: 0.8 };
}

function rook(): PieceGeo {
  const body = lathe([...BASE, V(0.26, 0.22), V(0.22, 0.32), V(0.21, 0.6), V(0.26, 0.64), V(0.29, 0.68), V(0.29, 0.82), V(0.22, 0.82), V(0.22, 0.76), V(0.0001, 0.76)]);
  const merlons: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.BoxGeometry(0.12, 0.13, 0.09);
    b.translate(0, 0.885, 0.245);
    b.rotateY((i / 6) * Math.PI * 2);
    merlons.push(b);
  }
  const trim = merge([torus(0.3, 0.025, 0.15), torus(0.265, 0.025, 0.635), ...merlons.slice(0, 0)]);
  const fullBody = merge([body, ...merlons]);
  // arrow slit
  const slit = new THREE.BoxGeometry(0.04, 0.14, 0.03);
  slit.translate(0, 0.46, 0.21);
  const trim2 = merge([trim, slit]);
  return { body: fullBody, trim: trim2, height: 0.95 };
}

function bishop(): PieceGeo {
  const body = lathe([
    ...BASE,
    V(0.2, 0.22),
    V(0.14, 0.42),
    V(0.12, 0.56),
    V(0.2, 0.6),
    V(0.2, 0.63),
    V(0.12, 0.66),
    V(0.15, 0.72),
    V(0.17, 0.8),
    V(0.15, 0.9),
    V(0.09, 0.99),
    V(0.03, 1.03),
    ...arc(0, 1.08, 0.05, -Math.PI / 2, Math.PI / 2, 6),
  ]);
  const slash = new THREE.BoxGeometry(0.03, 0.2, 0.36);
  slash.rotateX(0.0);
  slash.rotateZ(0.55);
  slash.translate(0.02, 0.86, 0);
  const trim = merge([torus(0.3, 0.025, 0.15), torus(0.2, 0.025, 0.615), slash]);
  return { body, trim, height: 1.15 };
}

function queen(): PieceGeo {
  const body = lathe([
    ...BASE,
    V(0.23, 0.22),
    V(0.15, 0.5),
    V(0.13, 0.7),
    V(0.22, 0.75),
    V(0.22, 0.78),
    V(0.14, 0.81),
    V(0.17, 0.9),
    V(0.24, 1.04),
    V(0.2, 1.06),
    V(0.1, 1.1),
    V(0.0001, 1.12),
  ]);
  const spikes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const s = new THREE.SphereGeometry(0.04, 8, 6);
    s.translate(0, 1.08, 0.22);
    s.rotateY((i / 9) * Math.PI * 2);
    spikes.push(s);
  }
  const orb = new THREE.SphereGeometry(0.075, 12, 10);
  orb.translate(0, 1.2, 0);
  const trim = merge([torus(0.3, 0.025, 0.15), torus(0.22, 0.026, 0.765), ...spikes, orb]);
  return { body, trim, height: 1.3 };
}

function king(): PieceGeo {
  const body = lathe([
    ...BASE,
    V(0.24, 0.22),
    V(0.16, 0.52),
    V(0.14, 0.76),
    V(0.23, 0.8),
    V(0.23, 0.83),
    V(0.15, 0.86),
    V(0.18, 0.96),
    V(0.24, 1.1),
    V(0.24, 1.15),
    V(0.12, 1.2),
    V(0.0001, 1.22),
  ]);
  const v = new THREE.BoxGeometry(0.07, 0.3, 0.07);
  v.translate(0, 1.36, 0);
  const h = new THREE.BoxGeometry(0.22, 0.07, 0.07);
  h.translate(0, 1.4, 0);
  const trim = merge([torus(0.3, 0.025, 0.15), torus(0.23, 0.026, 0.815), torus(0.24, 0.022, 1.12), v, h]);
  return { body, trim, height: 1.5 };
}

function knight(): PieceGeo {
  const base = lathe([...BASE, V(0.27, 0.2), V(0.25, 0.24), V(0.0001, 0.25)]);
  const s = new THREE.Shape();
  s.moveTo(-0.2, 0.18);
  s.lineTo(0.22, 0.18);
  s.quadraticCurveTo(0.24, 0.36, 0.12, 0.52);
  s.quadraticCurveTo(0.26, 0.6, 0.36, 0.66);
  s.quadraticCurveTo(0.42, 0.72, 0.36, 0.8);
  s.quadraticCurveTo(0.26, 0.86, 0.14, 0.9);
  s.lineTo(0.1, 1.02);
  s.lineTo(0.03, 0.93);
  s.quadraticCurveTo(-0.12, 0.92, -0.2, 0.78);
  s.quadraticCurveTo(-0.3, 0.55, -0.24, 0.32);
  s.lineTo(-0.2, 0.18);
  const head = new THREE.ExtrudeGeometry(s, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 3,
    curveSegments: 10,
  });
  head.translate(0, 0, -0.09);
  // head faces +x; the piece component yaws it so its profile shows
  // mane ridge
  const mane: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.BoxGeometry(0.05, 0.08, 0.07);
    const t = i / 5;
    const x = -0.22 + t * 0.2;
    const y = 0.42 + t * 0.46;
    b.rotateZ(0.6);
    b.translate(x - 0.035, y, 0);
    mane.push(b);
  }
  const eyeL = new THREE.SphereGeometry(0.03, 8, 6);
  eyeL.translate(0.25, 0.76, 0.125);
  const eyeR = new THREE.SphereGeometry(0.03, 8, 6);
  eyeR.translate(0.25, 0.76, -0.125);
  const body = merge([base, head]);
  const trim = merge([torus(0.3, 0.025, 0.15), ...mane, eyeL, eyeR]);
  return { body, trim, height: 1.05 };
}

const cache = new Map<PieceSymbol, PieceGeo>();
export function pieceGeo(t: PieceSymbol): PieceGeo {
  if (!cache.has(t)) {
    const fn = { p: pawn, r: rook, n: knight, b: bishop, q: queen, k: king }[t];
    cache.set(t, fn());
  }
  return cache.get(t)!;
}
