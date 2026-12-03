/**
 * Procedural model building: every landmark is merged into a single
 * vertex-coloured geometry (one draw call), with side lists for glowing
 * windows, banners, smoke sources and colliders.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, mulberry } from './core';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

export interface Glow {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  color: string;
  /** Glows at all hours (lava, magic) rather than only at night. */
  always?: boolean;
}
export interface FlagSpot {
  x: number;
  y: number;
  z: number;
  ry: number;
  s: number;
}
export interface SmokeSpot {
  x: number;
  y: number;
  z: number;
  s: number;
}

export class Builder {
  parts: THREE.BufferGeometry[] = [];
  glows: Glow[] = [];
  flags: FlagSpot[] = [];
  smokes: SmokeSpot[] = [];
  colliders: { x: number; z: number; r: number }[] = [];

  add(g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, shade = 0) {
    const geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    geo.applyMatrix4(_m);
    const n = geo.attributes.position.count;
    const col = new Float32Array(n * 3);
    _c.set(color);
    const pos = geo.attributes.position;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      const yy = pos.getY(i);
      if (yy < minY) minY = yy;
      if (yy > maxY) maxY = yy;
    }
    const span = Math.max(1e-3, maxY - minY);
    for (let i = 0; i < n; i++) {
      // subtle vertical gradient gives flat-shaded models some depth
      const k = 1 - shade * (1 - (pos.getY(i) - minY) / span);
      col[i * 3] = _c.r * k;
      col[i * 3 + 1] = _c.g * k;
      col[i * 3 + 2] = _c.b * k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.deleteAttribute('uv');
    this.parts.push(geo);
    return this;
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, ry = 0, rx = 0, rz = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz, 1, 1, 1, 0.25);
  }
  /** Cylinder standing on y (base at y). */
  cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, color: string, seg = 8, rx = 0, rz = 0, ry = 0) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    g.translate(0, h / 2, 0);
    return this.add(g, color, x, y, z, rx, ry, rz, 1, 1, 1, 0.3);
  }
  cone(r: number, h: number, x: number, y: number, z: number, color: string, seg = 8, rx = 0, rz = 0, ry = 0) {
    const g = new THREE.ConeGeometry(r, h, seg);
    g.translate(0, h / 2, 0);
    return this.add(g, color, x, y, z, rx, ry, rz, 1, 1, 1, 0.25);
  }
  ball(r: number, x: number, y: number, z: number, color: string, sx = 1, sy = 1, sz = 1, detail = 1) {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, x, y, z, 0, 0, 0, sx, sy, sz, 0.3);
  }
  /** Gabled roof prism: ridge runs along local z. */
  roof(w: number, h: number, d: number, x: number, y: number, z: number, color: string, ry = 0) {
    const g = new THREE.CylinderGeometry(0.001, 1, 1, 4, 1);
    g.rotateY(Math.PI / 4);
    g.translate(0, 0.5, 0);
    return this.add(g, color, x, y, z, 0, ry, 0, w * 0.72, h, d * 0.72, 0.2);
  }
  /** A chess-rook tower: tapered shaft, flared collar and crenellations. */
  rook(x: number, y: number, z: number, r: number, h: number, stone: string, cap: string, merlons = 6) {
    this.cyl(r * 0.86, r * 1.08, h * 0.12, x, y, z, stone, 10);
    this.cyl(r * 0.8, r * 0.86, h * 0.7, x, y + h * 0.12, z, stone, 10);
    this.cyl(r * 1.08, r * 0.8, h * 0.08, x, y + h * 0.82, z, stone, 10);
    this.cyl(r * 1.08, r * 1.08, h * 0.1, x, y + h * 0.9, z, cap, 10);
    for (let i = 0; i < merlons; i++) {
      const a = (i / merlons) * TAU;
      this.box(r * 0.5, h * 0.09, r * 0.3, x + Math.sin(a) * r * 0.93, y + h * 1.04, z + Math.cos(a) * r * 0.93, cap, a);
    }
    return this;
  }
  /** A house: box walls and a gabled roof, with a lit window. */
  hut(x: number, y: number, z: number, w: number, d: number, hgt: number, wall: string, roofC: string, ry = 0, lit = '#ffb648') {
    this.box(w, hgt, d, x, y + hgt / 2, z, wall, ry);
    this.roof(w * 1.25, hgt * 0.8, d * 1.25, x, y + hgt, z, roofC, ry);
    if (lit) {
      const ox = Math.sin(ry) * (d / 2 + 0.03);
      const oz = Math.cos(ry) * (d / 2 + 0.03);
      this.glow(x + ox, y + hgt * 0.55, z + oz, w * 0.26, hgt * 0.3, 0.06, lit, ry);
    }
    this.collide(x, z, Math.max(w, d) * 0.6);
    return this;
  }
  glow(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, ry = 0, always = false) {
    this.glows.push({ x, y, z, sx, sy, sz, ry, color, always });
    return this;
  }
  flag(x: number, y: number, z: number, ry = 0, s = 1) {
    this.flags.push({ x, y, z, ry, s });
    return this;
  }
  /** Pole with a banner at the top. */
  banner(x: number, y: number, z: number, h: number, ry = 0, s = 1, pole = '#3a2c20') {
    this.cyl(0.06, 0.08, h, x, y, z, pole, 5);
    this.flag(x, y + h - 0.55 * s, z, ry, s);
    return this;
  }
  smoke(x: number, y: number, z: number, s = 1) {
    this.smokes.push({ x, y, z, s });
    return this;
  }
  collide(x: number, z: number, r: number) {
    this.colliders.push({ x, z, r });
    return this;
  }
  build() {
    const g = mergeGeometries(this.parts, false)!;
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

export interface Landmark {
  geo: THREE.BufferGeometry;
  glows: Glow[];
  flags: FlagSpot[];
  smokes: SmokeSpot[];
  colliders: { x: number; z: number; r: number }[];
}

const IVORY = '#e9dfc6';
const IVORY_D = '#cdbf9e';
const GOLD = '#e0a93a';
const GOLD_D = '#b7802a';
const WOOD = '#6b4a2e';
const WOOD_D = '#47311f';
const THATCH = '#b8964f';
const OBS = '#2a2630';
const OBS_D = '#17141c';
const IRON = '#4a4a52';
const BLOOD = '#6e1616';

function ringWall(b: Builder, r: number, h: number, thick: number, n: number, color: string, cap: string, gapAt = -1, gapWidth = 0) {
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    if (gapAt >= 0 && Math.abs(Math.atan2(Math.sin(a - gapAt), Math.cos(a - gapAt))) < gapWidth) continue;
    const len = (TAU * r) / n + 0.25;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    b.box(len, h, thick, x, h / 2, z, color, a);
    b.box(len, 0.28, thick + 0.25, x, h + 0.14, z, cap, a);
    for (let k = -1; k <= 1; k++) {
      const t = (k * len) / 3;
      b.box(len / 6, 0.45, thick * 0.4, x + Math.cos(a) * t + Math.sin(a) * thick * 0.4, h + 0.5, z - Math.sin(a) * t + Math.cos(a) * thick * 0.4, cap, a);
    }
    b.collide(x, z, len * 0.5);
    b.collide(x + Math.cos(a) * len * 0.3, z - Math.sin(a) * len * 0.3, len * 0.35);
    b.collide(x - Math.cos(a) * len * 0.3, z + Math.sin(a) * len * 0.3, len * 0.35);
  }
}

/** Sunspire: the golden capital. Its gate faces north (-z). */
function capital(): Builder {
  const b = new Builder();
  const R = 6.4;
  const gate = Math.PI; // -z
  ringWall(b, R, 3.4, 0.9, 14, IVORY, IVORY_D, gate, 0.3);
  for (let i = 0; i < 7; i++) {
    const a = gate + ((i + 0.5) / 7) * TAU + TAU / 14;
    const x = Math.sin(a) * R;
    const z = Math.cos(a) * R;
    b.rook(x, 0, z, 1.05, 6.2, IVORY, GOLD, 6);
    b.cone(0.95, 2.1, x, 6.75, z, GOLD_D, 8);
    b.collide(x, z, 1.25);
    if (i % 2 === 0) b.banner(x, 8.7, z, 2.2, a, 0.9, GOLD_D);
    b.glow(x + Math.sin(a) * 0.93, 3.6, z + Math.cos(a) * 0.93, 0.22, 0.5, 0.08, '#ffc058', a);
  }
  // gatehouse
  for (const sx of [-1, 1]) {
    b.rook(sx * 1.9, 0, -R, 1.15, 6.8, IVORY, GOLD, 6);
    b.cone(1.05, 2.4, sx * 1.9, 7.4, -R, GOLD, 8);
    b.banner(sx * 1.9, 9.7, -R, 2.4, Math.PI, 1, GOLD_D);
    b.collide(sx * 1.9, -R, 1.3);
    b.glow(sx * 1.9, 3.2, -R - 1.0, 0.24, 0.6, 0.08, '#ffc058', 0);
  }
  b.box(2.8, 1.2, 1.0, 0, 4.4, -R, IVORY);
  b.box(2.8, 0.3, 1.2, 0, 5.1, -R, GOLD);
  b.box(0.9, 0.9, 0.2, 0, 4.4, -R - 0.55, GOLD_D);
  // great keep: a king among rooks
  b.cyl(3.0, 3.3, 1.2, 0, 0, 1, IVORY_D, 12);
  b.rook(0, 1.2, 1, 2.3, 9.5, IVORY, GOLD, 8);
  b.cyl(1.5, 1.7, 3.2, 0, 11.3, 1, IVORY, 10);
  b.cyl(1.8, 1.5, 0.4, 0, 14.5, 1, GOLD, 10);
  b.cone(1.7, 4.2, 0, 14.9, 1, GOLD, 10);
  b.ball(0.38, 0, 19.3, 1, '#fff0b0');
  b.box(0.16, 1.2, 0.16, 0, 20.1, 1, '#fff0b0');
  b.box(0.7, 0.16, 0.16, 0, 20.3, 1, '#fff0b0');
  b.collide(0, 1, 3.4);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + TAU / 8;
    const x = Math.sin(a) * 2.6;
    const z = 1 + Math.cos(a) * 2.6;
    b.cyl(0.55, 0.6, 7.8, x, 1.2, z, IVORY, 8);
    b.cone(0.75, 1.8, x, 9.0, z, GOLD_D, 8);
    b.glow(x + Math.sin(a) * 0.58, 6.5, z + Math.cos(a) * 0.58, 0.2, 0.55, 0.06, '#ffd070', a);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.glow(Math.sin(a) * 2.02, 6.2, 1 + Math.cos(a) * 2.02, 0.26, 0.7, 0.06, '#ffd070', a);
    b.glow(Math.sin(a) * 1.62, 12.6, 1 + Math.cos(a) * 1.62, 0.22, 0.6, 0.06, '#ffe090', a);
  }
  // town houses inside the wall
  const rnd = mulberry(11);
  for (let i = 0; i < 9; i++) {
    const a = gate + 0.6 + (i / 9) * (TAU - 1.2);
    const r = 4.5 + rnd() * 0.5;
    b.hut(Math.sin(a) * r, 0, 1 + Math.cos(a) * r * 0.92 - 1, 1.1 + rnd() * 0.3, 1.2, 1.3 + rnd() * 0.6, '#d8c8a4', i % 3 ? '#a0522d' : GOLD_D, a);
  }
  // road flags outside the gate
  for (const sx of [-1, 1]) for (const dz of [-9.5, -12.5]) b.banner(sx * 2.2, 0, dz, 3.4, Math.PI, 0.9, GOLD_D);
  return b;
}

/** Thornfield Crossing: a raiding camp of black tents on the border. */
function thornfield(): Builder {
  const b = new Builder();
  const rnd = mulberry(21);
  // spiked barricades
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    if (Math.abs(Math.atan2(Math.sin(a - 2.2), Math.cos(a - 2.2))) < 0.42) continue;
    const r = 6.2 + rnd() * 0.4;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    b.cone(0.16, 1.9 + rnd() * 0.5, x, 0, z, WOOD_D, 5, Math.cos(a) * 0.5, -Math.sin(a) * 0.5);
    b.cone(0.14, 1.7, x + Math.cos(a) * 0.5, 0, z - Math.sin(a) * 0.5, WOOD, 5, Math.cos(a) * 0.6, -Math.sin(a) * 0.6);
    b.collide(x, z, 0.75);
  }
  const tents: [number, number, number][] = [[-2.6, -1.5, 1.5], [2.6, -2.2, 1.3], [3.0, 2.0, 1.4], [-2.4, 2.8, 1.2], [0.2, -3.8, 1.1]];
  for (const [x, z, s] of tents) {
    b.cone(1.5 * s, 2.3 * s, x, 0, z, OBS, 6);
    b.cone(1.56 * s, 0.5 * s, x, 0, z, BLOOD, 6);
    b.cyl(0.04, 0.04, 0.8, x, 2.2 * s, z, WOOD_D, 4);
    b.collide(x, z, 1.25 * s);
  }
  // warlord's pavilion
  b.cyl(2.1, 2.2, 1.5, 0, 0, 0.6, BLOOD, 8);
  b.cone(2.5, 2.4, 0, 1.5, 0.6, OBS, 8);
  b.banner(0, 3.6, 0.6, 2.6, 0, 1.2);
  b.collide(0, 0.6, 2.3);
  // watchtower
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) b.cyl(0.09, 0.11, 5, -4.6 + dx, 0, -3.6 + dz, WOOD_D, 5);
  b.box(1.9, 0.18, 1.9, -4.6, 5, -3.6, WOOD);
  b.box(1.9, 0.6, 0.1, -4.6, 5.4, -4.5, WOOD_D);
  b.box(1.9, 0.6, 0.1, -4.6, 5.4, -2.7, WOOD_D);
  b.roof(2.4, 1.1, 2.4, -4.6, 6.4, -3.6, OBS);
  for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) b.cyl(0.05, 0.05, 1.4, -4.6 + dx, 5, -3.6 + dz, WOOD_D, 4);
  b.banner(-4.6, 7.2, -3.6, 2, 0.6, 0.9);
  b.collide(-4.6, -3.6, 1.1);
  // campfires
  for (const [x, z] of [[0.6, 3.6], [-1.2, -2.6]] as [number, number][]) {
    for (let i = 0; i < 5; i++) b.cyl(0.07, 0.07, 0.9, x, 0.08, z, WOOD_D, 4, Math.PI / 2, 0, (i / 5) * Math.PI);
    b.glow(x, 0.38, z, 0.5, 0.55, 0.5, '#ff7a22', 0.6, true);
    b.smoke(x, 0.8, z, 0.7);
  }
  b.banner(4.9, 0, -4.0, 4.2, 1.2, 1.1);
  b.banner(-5.2, 0, 3.2, 4.2, -0.8, 1.1);
  return b;
}

/** Blackwood Fort: a log palisade hidden in the old forest. */
function blackwood(): Builder {
  const b = new Builder();
  const rnd = mulberry(31);
  const R = 6.3;
  const gate = 0.9;
  const n = 46;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    if (Math.abs(Math.atan2(Math.sin(a - gate), Math.cos(a - gate))) < 0.2) continue;
    const x = Math.sin(a) * R;
    const z = Math.cos(a) * R;
    const h = 3.2 + rnd() * 0.7;
    b.cyl(0.4, 0.44, h, x, 0, z, i % 2 ? WOOD : WOOD_D, 6);
    b.cone(0.4, 0.8, x, h, z, WOOD_D, 6);
    if (i % 2 === 0) b.collide(x, z, 0.9);
  }
  for (const s of [-1, 1]) {
    const a = gate + s * 0.3;
    const x = Math.sin(a) * R;
    const z = Math.cos(a) * R;
    b.box(1.5, 6.2, 1.5, x, 3.1, z, WOOD_D, a);
    b.box(2.1, 0.2, 2.1, x, 6.2, z, WOOD, a);
    b.roof(2.7, 1.5, 2.7, x, 7.5, z, '#2c3324', a);
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) b.cyl(0.07, 0.07, 1.3, x + dx, 6.2, z + dz, WOOD_D, 4);
    b.banner(x, 8.6, z, 2.2, a, 1);
    b.glow(x + Math.sin(a) * 0.78, 4.4, z + Math.cos(a) * 0.78, 0.3, 0.45, 0.06, '#ff8a30', a);
    b.collide(x, z, 1.1);
  }
  b.box(2.6, 0.5, 0.5, Math.sin(gate) * R, 4.4, Math.cos(gate) * R, WOOD_D, gate);
  // great hall
  b.box(4.6, 2.4, 3.2, -0.6, 1.2, -0.4, WOOD, 0.4);
  b.roof(5.6, 2.3, 4.2, -0.6, 2.4, -0.4, '#2c3324', 0.4);
  b.glow(-0.6 + Math.sin(0.4) * 1.63, 1.3, -0.4 + Math.cos(0.4) * 1.63, 0.6, 0.9, 0.06, '#ff8a30', 0.4);
  b.cyl(0.3, 0.36, 1.4, -1.8, 3.4, -0.9, IRON, 6);
  b.smoke(-1.8, 5.0, -0.9, 0.9);
  b.collide(-0.6, -0.4, 2.6);
  b.hut(2.9, 0, 2.6, 1.6, 1.4, 1.5, WOOD_D, '#2c3324', 1.2, '#ff8a30');
  b.hut(-3.4, 0, 2.9, 1.5, 1.3, 1.4, WOOD_D, '#2c3324', -0.5, '#ff8a30');
  // totem of skulls and a brazier
  b.cyl(0.18, 0.22, 3.4, 2.4, 0, -2.6, WOOD_D, 6);
  b.ball(0.32, 2.4, 3.6, -2.6, '#d8d2c0');
  b.glow(1.2, 0.6, -3.0, 0.5, 0.6, 0.5, '#ff6a1c', 0.3, true);
  b.smoke(1.2, 1.1, -3.0, 0.6);
  return b;
}

/** Ironmoor Mines: forges that never cool. */
function ironmoor(): Builder {
  const b = new Builder();
  const rnd = mulberry(41);
  // slag heaps and the hill the mine bites into
  b.cone(5.6, 6.5, -1.5, 0, -3.8, '#4e4b48', 7);
  b.cone(3.8, 4.4, 3.2, 0, -4.6, '#3e3c3c', 6);
  b.cone(2.6, 3.0, -5.4, 0, -1.0, '#55504a', 6);
  b.collide(-1.5, -3.8, 4.2).collide(3.2, -4.6, 2.8).collide(-5.4, -1, 1.9);
  // mine mouth
  b.box(2.6, 2.6, 1.2, -1.2, 1.3, -0.5, '#0c0b0d');
  b.box(0.4, 3.0, 0.5, -2.7, 1.5, 0.1, WOOD_D);
  b.box(0.4, 3.0, 0.5, 0.3, 1.5, 0.1, WOOD_D);
  b.box(3.6, 0.45, 0.6, -1.2, 3.1, 0.1, WOOD);
  b.glow(-1.2, 1.0, 0.0, 1.4, 1.2, 0.1, '#ff5a14', 0, true);
  // rails and an ore cart
  b.box(0.12, 0.08, 6, -1.6, 0.05, 3.2, IRON);
  b.box(0.12, 0.08, 6, -0.8, 0.05, 3.2, IRON);
  b.box(1.0, 0.7, 1.4, -1.2, 0.6, 3.6, IRON);
  b.ball(0.5, -1.2, 1.0, 3.6, '#201c1c', 1, 0.6, 1.2);
  // forge hall and three chimneys
  b.box(4.4, 2.8, 3.4, 4.0, 1.4, 1.6, '#3c3a40', 0.25);
  b.roof(5.2, 1.6, 4.2, 4.0, 2.8, 1.6, '#232228', 0.25);
  b.collide(4.0, 1.6, 2.8);
  for (let i = 0; i < 3; i++) {
    b.glow(4.0 + Math.sin(0.25) * 1.73 + (i - 1) * 1.2 * Math.cos(0.25), 1.2, 1.6 + Math.cos(0.25) * 1.73 - (i - 1) * 1.2 * Math.sin(0.25), 0.55, 0.9, 0.06, '#ff6a1c', 0.25, true);
  }
  const stacks: [number, number, number][] = [[2.6, 0.4, 8.5], [4.6, -0.2, 10.5], [6.2, 1.2, 7.4]];
  for (const [x, z, h] of stacks) {
    b.cyl(0.5, 0.85, h, x, 0, z, '#33313a', 8);
    b.cyl(0.62, 0.5, 0.5, x, h, z, '#1d1b22', 8);
    b.glow(x, h + 0.45, z, 0.7, 0.2, 0.7, '#ff7a22', 0, true);
    b.smoke(x, h + 0.9, z, 1.5);
    b.collide(x, z, 0.9);
  }
  // scaffold crane
  b.cyl(0.1, 0.12, 5.5, -4.2, 0, 3.6, WOOD_D, 5);
  b.box(3.4, 0.16, 0.16, -3.0, 5.3, 3.6, WOOD, 0, 0, 0.12);
  b.cyl(0.03, 0.03, 2.6, -1.6, 2.5, 3.6, '#18181a', 4);
  b.box(0.6, 0.5, 0.6, -1.6, 2.2, 3.6, IRON);
  // iron fence with banners
  for (let i = 0; i < 12; i++) {
    const a = 0.5 + (i / 12) * 2.6;
    const r = 7 + rnd() * 0.3;
    b.cone(0.13, 1.8, Math.sin(a) * r, 0, Math.cos(a) * r, IRON, 4);
  }
  b.banner(1.2, 0, 5.6, 4.4, 0.4, 1.1);
  b.banner(-3.6, 0, 5.2, 4.4, -0.3, 1.1);
  b.banner(4.6, 10.9, -0.2, 2, 0.4, 0.9);
  return b;
}

/** The Ashen Abbey: a burned nave and a broken spire. */
function abbey(): Builder {
  const b = new Builder();
  const rnd = mulberry(51);
  const STONE = '#5a534e';
  const SOOT = '#2b2726';
  // nave with a caved-in roof
  b.box(0.7, 5.0, 9.0, -2.4, 2.5, 0, STONE);
  b.box(0.7, 3.2, 9.0, 2.4, 1.6, 0, STONE);
  b.box(0.7, 2.2, 3.2, 2.4, 4.2, -2.6, SOOT);
  b.box(5.4, 6.4, 0.8, 0, 3.2, 4.6, STONE);
  b.roof(6.8, 2.6, 1.2, 0, 6.4, 4.6, SOOT);
  b.box(3.0, 0.4, 4.6, -1.2, 5.3, -2.0, SOOT, 0, 0, 0.55);
  b.collide(-2.4, -3, 1.6).collide(-2.4, 0, 1.6).collide(-2.4, 3, 1.6).collide(2.4, -3, 1.6).collide(2.4, 0, 1.6).collide(2.4, 3, 1.6).collide(0, 4.6, 2.4);
  // buttresses and gothic windows burning with witch-light
  for (let i = 0; i < 4; i++) {
    const z = -3.4 + i * 2.2;
    b.box(0.5, 3.6, 0.6, -3.0, 1.8, z, SOOT, 0, 0, -0.14);
    b.box(0.5, 2.4, 0.6, 3.0, 1.2, z, SOOT, 0, 0, 0.14);
    b.glow(-2.78, 2.8, z + 1.1, 0.06, 1.5, 0.5, '#7dff9a', 0, true);
    if (i < 3) b.glow(2.78, 1.7, z + 1.1, 0.06, 1.2, 0.5, '#7dff9a', 0, true);
  }
  b.glow(0, 4.4, 5.02, 1.1, 1.1, 0.06, '#b06cff', 0, true);
  b.glow(0, 1.3, 5.02, 1.0, 2.2, 0.06, '#0c0a0c', 0, true);
  // the broken spire
  b.box(3.0, 9.0, 3.0, 0, 4.5, -5.6, STONE);
  b.box(3.3, 0.4, 3.3, 0, 9.0, -5.6, SOOT);
  b.cyl(1.2, 1.9, 4.2, 0.2, 9.2, -5.6, SOOT, 4, 0, -0.12, Math.PI / 4);
  b.cone(0.9, 2.6, 1.3, 12.6, -5.4, SOOT, 4, 0, -0.9, Math.PI / 4);
  b.cone(0.5, 1.6, -0.7, 13.0, -5.9, STONE, 4, 0.2, 0.3);
  b.glow(0, 6.6, -4.08, 0.6, 1.5, 0.06, '#7dff9a', 0, true);
  b.glow(1.52, 6.6, -5.6, 0.06, 1.5, 0.6, '#7dff9a', 0, true);
  b.collide(0, -5.6, 2.4);
  b.smoke(0.4, 13.2, -5.6, 1.3);
  b.smoke(-1.0, 5.4, -1.0, 1.0);
  // toppled spire top lying in the yard
  b.cone(1.1, 4.4, 5.6, 0.6, -4.6, SOOT, 4, Math.PI / 2 - 0.12, 0, 0.9);
  // graveyard
  for (let i = 0; i < 16; i++) {
    const x = 4.4 + (i % 4) * 1.0 + rnd() * 0.3;
    const z = 0.2 + Math.floor(i / 4) * 1.3 + rnd() * 0.3;
    if (rnd() < 0.3) {
      b.box(0.12, 0.9, 0.12, x, 0.45, z, SOOT, 0, 0, (rnd() - 0.5) * 0.4);
      b.box(0.5, 0.12, 0.12, x, 0.65, z, SOOT);
    } else b.box(0.45, 0.7 + rnd() * 0.3, 0.14, x, 0.35, z, '#6a655f', (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.3);
  }
  // charred trees
  for (const [x, z] of [[-5.4, 3.2], [-6.0, -2.4], [5.8, 5.6]] as [number, number][]) {
    b.cyl(0.1, 0.26, 3.6, x, 0, z, '#1a1616', 5, 0.08, 0.06);
    b.cyl(0.04, 0.1, 1.6, x, 2.2, z, '#1a1616', 4, 0.9, 0.2);
    b.cyl(0.04, 0.09, 1.4, x, 2.7, z, '#1a1616', 4, -0.8, -0.5);
    b.collide(x, z, 0.4);
  }
  b.banner(-3.6, 0, 6.2, 4.6, 0, 1.1);
  b.banner(3.6, 0, 6.2, 4.6, 0, 1.1);
  return b;
}

/** Frostgate Keep: pale towers of ice guarding the pass. */
function frostgate(): Builder {
  const b = new Builder();
  const rnd = mulberry(61);
  const ICE = '#a9c6de';
  const ICE_D = '#6f8fb0';
  const FROST = '#e6f2fb';
  // curtain wall with a gate facing south-east
  b.box(13, 4.2, 1.3, 0, 2.1, 3.4, ICE_D, 0.5);
  b.box(13, 0.4, 1.6, 0, 4.4, 3.4, FROST, 0.5);
  b.box(2.0, 2.8, 1.5, 0, 1.4, 3.4, '#0e1622', 0.5);
  for (let k = -3; k <= 3; k++) {
    const t = k * 1.9;
    if (k !== 0) b.collide(Math.cos(0.5) * t, 3.4 - Math.sin(0.5) * t, 1.1);
    b.box(0.7, 0.6, 0.5, Math.cos(0.5) * t, 4.9, 3.4 - Math.sin(0.5) * t, FROST, 0.5);
  }
  const towers: [number, number, number, number][] = [[-5.6, 6.4, 1.3, 10], [5.6, 0.4, 1.3, 10], [-2.6, -1.4, 1.6, 15], [2.4, -3.4, 1.2, 12], [-5.2, -4.2, 1.0, 9]];
  for (const [x, z, r, h] of towers) {
    b.cyl(r * 0.72, r, h, x, 0, z, ICE, 6);
    b.cyl(r * 0.95, r * 0.72, 0.5, x, h, z, FROST, 6);
    b.cone(r * 0.9, h * 0.42, x, h + 0.5, z, ICE_D, 6);
    b.cone(r * 0.22, h * 0.2, x, h * 1.36, z, FROST, 4);
    b.glow(x + r * 0.8 * Math.sin(0.5), h * 0.62, z + r * 0.8 * Math.cos(0.5), 0.24, 0.8, 0.08, '#8fe6ff', 0.5, true);
    b.collide(x, z, r + 0.2);
  }
  // keep bridging the great towers
  b.box(4.6, 5.6, 2.6, -0.2, 2.8, -2.4, ICE_D, 0.38);
  b.box(4.9, 0.4, 2.9, -0.2, 5.8, -2.4, FROST, 0.38);
  b.collide(-0.2, -2.4, 2.4);
  b.banner(-2.6, 20.2, -1.4, 2.4, 0.5, 1.1, ICE_D);
  b.banner(-5.6, 13.4, 6.4, 2.0, 0.5, 0.9, ICE_D);
  b.banner(5.6, 13.4, 0.4, 2.0, 0.5, 0.9, ICE_D);
  // ice shards bursting from the ground
  for (let i = 0; i < 16; i++) {
    const a = rnd() * TAU;
    const r = 6.6 + rnd() * 2.4;
    const s = 0.5 + rnd() * 1.1;
    b.cone(0.5 * s, 2.6 * s, Math.sin(a) * r, -0.2, Math.cos(a) * r, i % 3 ? '#bfe3f5' : FROST, 4, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7);
  }
  b.glow(Math.sin(0.5) * 0.7, 1.2, 3.4 + Math.cos(0.5) * 0.7, 1.2, 1.9, 0.08, '#8fe6ff', 0.5, true);
  return b;
}

/** The Black Throne: the Dread Lord's citadel over a lake of fire. */
function throne(): Builder {
  const b = new Builder();
  const rnd = mulberry(71);
  // tiered obsidian plinth
  b.cyl(8.6, 9.4, 1.6, 0, 0, 0, OBS_D, 8);
  b.cyl(6.6, 7.4, 1.6, 0, 1.6, 0, OBS, 8);
  b.cyl(4.8, 5.4, 1.8, 0, 3.2, 0, OBS_D, 8);
  // stair facing south
  for (let i = 0; i < 8; i++) b.box(3.0, 0.5, 0.9, 0, 0.25 + i * 0.5, 10.4 - i * 0.85, '#34303c');
  // central spire: a black king
  b.cyl(2.3, 3.6, 12, 0, 5.0, 0, OBS, 8);
  b.cyl(3.0, 2.3, 1.0, 0, 17.0, 0, OBS_D, 8);
  b.cyl(1.7, 2.4, 8, 0, 18.0, 0, OBS, 8);
  b.cyl(2.4, 1.7, 0.9, 0, 26.0, 0, OBS_D, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.cone(0.5, 3.2, Math.sin(a) * 2.1, 26.8, Math.cos(a) * 2.1, OBS_D, 4, Math.cos(a) * 0.25, -Math.sin(a) * 0.25);
    b.glow(Math.sin(a) * 2.75, 10 + (i % 2) * 2.5, Math.cos(a) * 2.75, 0.3, 1.5, 0.1, '#ff3a1a', a, true);
    b.glow(Math.sin(a) * 1.98, 21.5, Math.cos(a) * 1.98, 0.26, 1.2, 0.1, '#ff5a22', a, true);
  }
  b.cone(1.5, 4.8, 0, 26.9, 0, OBS, 6);
  b.box(0.4, 3.0, 0.4, 0, 33, 0, '#ff5a22');
  b.box(1.7, 0.4, 0.4, 0, 33.4, 0, '#ff5a22');
  b.glow(0, 33, 0, 0.5, 3.1, 0.5, '#ff6a2a', 0, true);
  b.glow(0, 33.4, 0, 1.8, 0.5, 0.5, '#ff6a2a', 0, true);
  b.glow(0, 5.6, 4.9, 1.4, 2.6, 0.2, '#ff4a1a', 0, true);
  b.collide(0, 0, 9.2);
  // four black rooks
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + TAU / 8;
    const x = Math.sin(a) * 8.2;
    const z = Math.cos(a) * 8.2;
    b.rook(x, 0, z, 1.7, 13, OBS, OBS_D, 6);
    b.cone(1.2, 3.4, x, 14.3, z, '#3a1414', 6);
    b.glow(x, 13.9, z, 2.3, 0.25, 2.3, '#ff4a1a', a, true);
    b.glow(x + Math.sin(a) * 1.42, 7.4, z + Math.cos(a) * 1.42, 0.28, 1.2, 0.1, '#ff3a1a', a, true);
    b.banner(x, 17.4, z, 2.6, a, 1.3);
    // flying buttress to the spire
    b.box(0.6, 0.6, 6.6, x * 0.55, 13.2, z * 0.55, OBS_D, a, 0.62);
    b.collide(x, z, 2.0);
  }
  // jagged crown of rock
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + rnd() * 0.1;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.32) continue;
    const r = 11.2 + rnd() * 2.2;
    const s = 0.7 + rnd() * 1.4;
    b.cone(0.9 * s, 4.6 * s, Math.sin(a) * r, -0.3, Math.cos(a) * r, i % 2 ? '#1c1920' : '#26222b', 5, Math.cos(a) * 0.3, -Math.sin(a) * 0.3);
    b.collide(Math.sin(a) * r, Math.cos(a) * r, 0.9 * s);
  }
  for (const sx of [-1, 1]) {
    b.cyl(0.5, 0.65, 3.4, sx * 2.6, 0, 11.2, OBS_D, 6);
    b.glow(sx * 2.6, 3.7, 11.2, 0.7, 0.6, 0.7, '#ff7a22', 0, true);
    b.smoke(sx * 2.6, 4.2, 11.2, 0.8);
    b.banner(sx * 4.4, 0, 12.4, 5.4, 0, 1.4);
    b.collide(sx * 2.6, 11.2, 0.8);
  }
  b.smoke(0, 32, 0, 2.6);
  return b;
}

/** Millbrook: thatched farms around a windmill. The sails are a separate, turning mesh. */
function millbrook(): Builder {
  const b = new Builder();
  const rnd = mulberry(81);
  const huts: [number, number, number][] = [[-3.6, -2.2, 0.4], [-4.2, 2.2, 1.9], [-0.6, 4.4, 3.0], [3.4, 3.4, -2.3], [0.2, -4.6, 0.1], [-1.2, -0.4, 1.2]];
  for (const [x, z, ry] of huts) b.hut(x, 0, z, 1.9 + rnd() * 0.5, 1.6 + rnd() * 0.3, 1.4 + rnd() * 0.3, '#d9c7a0', rnd() < 0.5 ? THATCH : '#a8763a', ry);
  // windmill tower at (3.6, -2.4)
  b.cyl(1.0, 1.55, 5.4, 3.6, 0, -2.4, '#e2d6bb', 8);
  b.cone(1.3, 1.6, 3.6, 5.4, -2.4, '#8a4a2a', 8);
  b.glow(3.6, 2.6, -0.98, 0.3, 0.5, 0.06, '#ffb648', 0);
  b.box(0.5, 1.2, 0.1, 3.6, 0.6, -0.86, WOOD_D);
  b.collide(3.6, -2.4, 1.7);
  // well, hay bales, fences
  b.cyl(0.6, 0.6, 0.6, 0.9, 0, 1.0, '#8c8478', 8);
  b.box(0.1, 1.3, 0.1, 0.4, 0.65, 1.0, WOOD_D);
  b.box(0.1, 1.3, 0.1, 1.4, 0.65, 1.0, WOOD_D);
  b.roof(1.5, 0.5, 1.2, 0.9, 1.3, 1.0, '#8a4a2a');
  b.collide(0.9, 1.0, 0.8);
  for (let i = 0; i < 6; i++) b.cyl(0.45, 0.45, 0.7, 5.6 + (i % 3) * 1.0, 0.45, 0.6 + Math.floor(i / 3) * 1.0, '#d6b85a', 8, Math.PI / 2);
  for (let i = 0; i < 14; i++) {
    const a = 0.4 + (i / 14) * 2.4;
    const r = 6.9;
    b.box(0.1, 0.8, 0.1, Math.sin(a) * r, 0.4, Math.cos(a) * r, WOOD);
    b.box(1.3, 0.07, 0.07, Math.sin(a + 0.085) * r, 0.6, Math.cos(a + 0.085) * r, WOOD, a + 0.085 + Math.PI / 2 + Math.PI / 2);
  }
  b.banner(-1.6, 0, -6.0, 4, Math.PI, 1);
  return b;
}

/** Hollowmere: stilt huts and boats on the misty lake (lake lies to the west). */
function hollowmere(): Builder {
  const b = new Builder();
  const rnd = mulberry(91);
  const huts: [number, number, number][] = [[-2.0, 2.6, 0.6], [1.8, 3.4, -0.4], [3.4, -0.6, 1.4], [0.6, -3.4, 2.2], [-3.2, -2.6, 0.2]];
  for (const [x, z, ry] of huts) {
    for (const [dx, dz] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.5], [0.6, 0.5]]) b.cyl(0.07, 0.07, 0.8, x + dx, 0, z + dz, WOOD_D, 4);
    b.hut(x, 0.7, z, 1.7 + rnd() * 0.3, 1.5, 1.2, '#7a6248', '#4c5a44', ry, '#ffc470');
  }
  // drying racks and nets
  for (const [x, z] of [[-0.4, 0.4], [1.4, -1.2]] as [number, number][]) {
    b.box(0.08, 1.4, 0.08, x - 0.8, 0.7, z, WOOD);
    b.box(0.08, 1.4, 0.08, x + 0.8, 0.7, z, WOOD);
    b.box(1.8, 0.06, 0.06, x, 1.35, z, WOOD);
    for (let i = 0; i < 5; i++) b.box(0.1, 0.34, 0.03, x - 0.6 + i * 0.3, 1.14, z, '#b8c4c8');
  }
  b.banner(4.8, 0, 2.6, 3.8, 0.8, 0.9);
  b.glow(-0.6, 0.35, -1.4, 0.4, 0.45, 0.4, '#ff8a30', 0.4, true);
  return b;
}

/** Shrine of the Dawn: a ring of standing stones around an altar. */
function shrine(): Builder {
  const b = new Builder();
  const rnd = mulberry(101);
  const STONE = '#9c9a94';
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const x = Math.sin(a) * 4.2;
    const z = Math.cos(a) * 4.2;
    const h = 3.0 + rnd() * 1.3;
    b.box(1.0, h, 0.55, x, h / 2 - 0.1, z, i % 2 ? STONE : '#86847e', a + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.08);
    b.glow(x * 0.93, 1.6, z * 0.93, 0.3, 0.5, 0.05, '#ffe9a0', a, true);
    b.collide(x, z, 0.7);
    if (i % 3 === 0) {
      const a2 = ((i + 0.5) / n) * TAU;
      b.box(3.2, 0.5, 0.7, Math.sin(a2) * 4.2, 3.3, Math.cos(a2) * 4.2, STONE, a2);
    }
  }
  b.cyl(2.3, 2.5, 0.3, 0, 0, 0, '#b4b0a6', 12);
  b.cyl(1.5, 1.6, 0.3, 0, 0.3, 0, '#c6c2b6', 12);
  b.box(1.3, 0.8, 0.8, 0, 1.0, 0, '#d8d4c8');
  b.ball(0.28, 0, 1.75, 0, '#fff3b0');
  b.glow(0, 1.75, 0, 0.5, 0.5, 0.5, '#fff0a8', 0, true);
  b.collide(0, 0, 1.2);
  return b;
}

const MAKERS: Record<string, () => Builder> = { aurelia: capital, thornfield, blackwood, ironmoor, abbey, frostgate, throne, millbrook, hollowmere, shrine };

/** Landmarks are modelled small and stretched to tower over the riders: [xz scale, y scale]. */
export const LANDMARK_SCALE: Record<string, [number, number]> = {
  aurelia: [1.1, 1.5], thornfield: [1.1, 1.3], blackwood: [1.12, 1.4], ironmoor: [1.1, 1.35], abbey: [1.1, 1.4], frostgate: [1.1, 1.4],
  throne: [1.1, 1.3], millbrook: [1.2, 1.6], hollowmere: [1.2, 1.6], shrine: [1.1, 1.3],
};

export function buildLandmark(id: string): Landmark {
  const b = (MAKERS[id] ?? shrine)();
  const [k, ky] = LANDMARK_SCALE[id] ?? [1, 1];
  const geo = b.build();
  geo.scale(k, ky, k);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return {
    geo,
    glows: b.glows.map((g) => ({ ...g, x: g.x * k, y: g.y * ky, z: g.z * k, sx: g.sx * k, sy: g.sy * ky, sz: g.sz * k })),
    flags: b.flags.map((f) => ({ ...f, x: f.x * k, y: f.y * ky, z: f.z * k, s: f.s * 1.15 })),
    smokes: b.smokes.map((f) => ({ ...f, x: f.x * k, y: f.y * ky, z: f.z * k })),
    colliders: b.colliders.map((c) => ({ x: c.x * k, z: c.z * k, r: c.r * k })),
  };
}

/** Local position of the Millbrook windmill hub, for the turning sails. */
export const MILL_HUB: [number, number, number] = [3.6, 5.0, -1.1];
