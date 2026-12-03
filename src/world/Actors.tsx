import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CHESTS, LOCATIONS, NPCS, PATROLS } from '../campaign/worldData';
import { patrolGrace, useCampaign } from '../campaign/store';
import { shout, speak } from '../voice/voice';
import {
  HALF, TAU, W, angDiff, clamp, groundY, inWater, mulberry, resolveCollision, say, tod, trailPoint, type Bubble,
} from './core';
import { Builder } from './build';
import { FIELDS } from './Terrain';
import { makeFlagGeometry, makeFlagMaterial } from './Landmarks';
import { GIVE_UP, TAUNTS, chooseBark } from './barks';

// ------------------------------------------------------------------ pooled figure geometry

function torsoGeo() {
  const b = new Builder();
  b.cyl(0.3, 0.34, 0.1, 0, 0.6, 0, '#b8b8b8', 8);
  b.cyl(0.2, 0.29, 0.72, 0, 0.7, 0, '#ffffff', 8);
  b.cyl(0.24, 0.2, 0.08, 0, 1.42, 0, '#d8d8d8', 8);
  return b.build();
}
function headGeo() {
  const b = new Builder();
  b.ball(0.17, 0, 1.64, 0, '#ffffff');
  return b.build();
}
function hatGeo() {
  const b = new Builder();
  const dome = new THREE.SphereGeometry(0.21, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  b.add(dome, '#ffffff', 0, -0.03, 0);
  b.cyl(0.235, 0.235, 0.04, 0, -0.03, 0, '#c8c8c8', 8);
  b.cone(0.045, 0.14, 0, 0.17, 0, '#e8e8e8', 4);
  return b.build();
}
function limbGeo(w: number, len: number, d: number) {
  const b = new Builder();
  b.box(w, len, d, 0, -len / 2, 0, '#ffffff');
  return b.build();
}
function spearGeo() {
  const b = new Builder();
  b.cyl(0.028, 0.028, 2.3, 0, -0.9, 0, '#6b4a2e', 5);
  b.cone(0.07, 0.3, 0, 1.4, 0, '#dfe3ea', 4);
  return b.build();
}
function horseGeo() {
  const b = new Builder();
  b.add(new THREE.CapsuleGeometry(0.36, 0.95, 3, 8), '#ffffff', 0, 1.12, 0, Math.PI / 2, 0, 0);
  b.ball(0.39, 0, 1.16, 0.55, '#ffffff');
  b.cyl(0.17, 0.28, 0.85, 0, 1.3, 0.72, '#ffffff', 7, 0.6);
  b.cyl(0.1, 0.17, 0.56, 0, 1.98, 1.14, '#f2f2f2', 6, 2.0);
  b.box(0.08, 0.8, 0.26, 0, 1.72, 0.74, '#8a8a8a', 0, 0.6);
  b.cone(0.045, 0.18, 0.09, 2.02, 1.08, '#ffffff', 4);
  b.cone(0.045, 0.18, -0.09, 2.02, 1.08, '#ffffff', 4);
  b.cone(0.12, 0.85, 0, 1.3, -0.82, '#8a8a8a', 5, Math.PI - 0.45);
  return b.build();
}
function sheepGeo() {
  const b = new Builder();
  b.ball(0.42, 0, 0.55, 0, '#f2efe6', 0.85, 0.8, 1.25);
  b.ball(0.17, 0, 0.68, 0.55, '#2c2826', 0.9, 1, 1.2);
  for (const [x, z] of [[0.18, 0.3], [-0.18, 0.3], [0.18, -0.3], [-0.18, -0.3]]) b.box(0.08, 0.34, 0.08, x, 0.17, z, '#2c2826');
  return b.build();
}
function deerGeo() {
  const b = new Builder();
  b.ball(0.36, 0, 0.98, 0, '#9a6a3c', 0.75, 0.8, 1.5);
  b.cyl(0.09, 0.14, 0.6, 0, 1.08, 0.42, '#9a6a3c', 6, 0.45);
  b.ball(0.13, 0, 1.68, 0.76, '#a87646', 0.9, 0.9, 1.5);
  b.ball(0.12, 0, 1.0, -0.56, '#f2efe6');
  for (const [x, z] of [[0.13, 0.36], [-0.13, 0.36], [0.13, -0.4], [-0.13, -0.4]]) b.box(0.07, 0.72, 0.07, x, 0.36, z, '#7a5230');
  for (const s of [-1, 1]) {
    b.cyl(0.015, 0.025, 0.42, s * 0.07, 1.78, 0.68, '#e8dcc0', 4, 0, -s * 0.5);
    b.cyl(0.012, 0.018, 0.22, s * 0.2, 2.02, 0.68, '#e8dcc0', 4, 0.6, -s * 0.2);
  }
  return b.build();
}
function cartGeo() {
  const b = new Builder();
  b.box(1.3, 0.14, 2.1, 0, 0.75, -1.9, '#7a5a3a');
  b.box(0.1, 0.5, 2.1, 0.62, 1.03, -1.9, '#6b4a2e');
  b.box(0.1, 0.5, 2.1, -0.62, 1.03, -1.9, '#6b4a2e');
  b.box(1.3, 0.5, 0.1, 0, 1.03, -2.92, '#6b4a2e');
  b.box(1.1, 0.5, 1.5, 0, 1.2, -2.0, '#d6b85a');
  b.ball(0.5, 0, 1.5, -1.9, '#e2c768', 1.1, 0.6, 1.5);
  for (const s of [-1, 1]) {
    b.cyl(0.48, 0.48, 0.1, s * 0.74, 0.5, -1.9, '#47311f', 10, 0, Math.PI / 2);
    b.box(0.06, 0.06, 1.7, s * 0.3, 0.9, -0.35, '#47311f');
  }
  return b.build();
}
function chestGeo() {
  const b = new Builder();
  b.box(1.0, 0.5, 0.65, 0, 0.25, 0, '#6b3f1c');
  b.cyl(0.33, 0.33, 1.0, -0.5, 0.5, 0, '#7c4a22', 8, 0, -Math.PI / 2);
  for (const x of [-0.38, 0, 0.38]) b.box(0.1, 0.56, 0.7, x, 0.28, 0, '#e3b45a');
  b.box(1.04, 0.07, 0.69, 0, 0.5, 0, '#e3b45a');
  b.box(0.16, 0.2, 0.06, 0, 0.44, 0.34, '#ffe2a0');
  return b.build();
}

// ------------------------------------------------------------------ slots & styles

const N_ARMY = 14;
const ARMY0 = 0;
const PATROL0 = ARMY0 + N_ARMY;
const PATROL_SIZE = 5;
const NPC0 = PATROL0 + PATROLS.length * PATROL_SIZE;
const VILL0 = NPC0 + NPCS.length;
const N_VILL = 24;
const DRIVER0 = VILL0 + N_VILL;
const N_CARTS = 2;
const HUMANS = DRIVER0 + N_CARTS;
const HORSE_KNIGHT0 = 0;
const HORSE_PATROL0 = 2;
const HORSE_CART0 = HORSE_PATROL0 + PATROLS.length;
const HORSES = HORSE_CART0 + N_CARTS;
const N_COINS = 28;

interface Style {
  tunic: string;
  legs: string;
  skin: string;
  hat: string;
  /** Hat scale: x/z then y. 0 hides it. */
  hx: number;
  hy: number;
  spear: number;
  scale: number;
}
const S = (tunic: string, legs: string, hat: string, hx: number, hy: number, spear = 0, scale = 1, skin = '#e3b890'): Style => ({ tunic, legs, skin, hat, hx, hy, spear, scale });

const ST_PAWN = S('#e2b84a', '#8a7a5c', '#cfd3da', 1.0, 0.95, 1);
const ST_PAWN2 = S('#eadfbe', '#8a7a5c', '#cfd3da', 1.0, 0.95, 1);
const ST_KNIGHT = S('#cfd3da', '#9aa0aa', '#e2b84a', 1.02, 1.15, 1.1, 1.05);
const ST_BISHOP = S('#f4eede', '#f4eede', '#e2b84a', 0.8, 2.3, 0.92, 1.1);
const ST_BEARER = S('#27408f', '#8a7a5c', '#e2b84a', 1.0, 0.95, 1.45, 1.04);
const ST_DOM = S('#4a1c22', '#17131a', '#1c181e', 1.02, 1.3, 1, 1.02, '#b8a090');
const ST_DOM_RIDER = S('#1a1418', '#17131a', '#8e1414', 1.02, 1.5, 1.4, 1.08, '#b8a090');

const NPC_STYLE: Record<string, Style> = {
  marshal: S('#cfd3da', '#6a6a72', '#e2b84a', 1.02, 1.1, 1.1, 1.1),
  chronicler: S('#5a5470', '#5a5470', '#5a5470', 1.05, 0.9, 0, 1.0),
  miller: S('#efe8d8', '#7a5a3a', '#d6b85a', 1.7, 0.5, 0, 1.0),
  fisher: S('#3d6a8a', '#4a4038', '#8a4a2a', 1.4, 0.5, 0.9, 0.98),
  hermit: S('#ece6d2', '#ece6d2', '#ece6d2', 1.05, 1.0, 0.95, 1.02, '#d8b08a'),
  deserter: S('#2e2a30', '#1c1a1e', '#2e2a30', 1.08, 0.95, 0, 1.0, '#b8a090'),
};
const VILLAGER_TUNICS = ['#8a5a3a', '#5a7a4a', '#a8763a', '#6a5a7a', '#b89a6a', '#7a3a34', '#4a6a7a'];

// ------------------------------------------------------------------ transforms

const _base = new THREE.Matrix4();
const _loc = new THREE.Matrix4();
const _out = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qx = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
const XA = new THREE.Vector3(1, 0, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

interface Pools {
  torso: THREE.InstancedMesh;
  head: THREE.InstancedMesh;
  hat: THREE.InstancedMesh;
  leg: THREE.InstancedMesh;
  arm: THREE.InstancedMesh;
  spear: THREE.InstancedMesh;
  horse: THREE.InstancedMesh;
  horseLeg: THREE.InstancedMesh;
  cloth: THREE.InstancedMesh;
}

function part(mesh: THREE.InstancedMesh, i: number, px: number, py: number, pz: number, rx: number, sx = 1, sy = 1, sz = 1) {
  _loc.compose(_v.set(px, py, pz), _qx.setFromAxisAngle(XA, rx), _s.set(sx, sy, sz));
  _out.multiplyMatrices(_base, _loc);
  mesh.setMatrixAt(i, _out);
}

/**
 * Pose one pooled human. `swing` is the leg angle; `mounted` seats him on a horse;
 * `armR` overrides the right arm (work, pointing), NaN for the default.
 */
function human(P: Pools, st: Style, i: number, x: number, y: number, z: number, heading: number, swing: number, mounted: boolean, armR: number, tilt = 0) {
  const s = st.scale;
  _e.set(tilt, heading, 0, 'YXZ');
  _base.compose(_v.set(x, y + (mounted ? 0.74 : 0), z), _q.setFromEuler(_e), _s.set(s, s, s));
  P.torso.setMatrixAt(i, _base);
  P.head.setMatrixAt(i, _base);
  if (st.hx > 0) part(P.hat, i, 0, 1.7, 0, 0, st.hx, st.hy, st.hx);
  else P.hat.setMatrixAt(i, ZERO);
  if (mounted) {
    part(P.leg, i * 2, 0.3, 0.72, 0.02, -0.75);
    part(P.leg, i * 2 + 1, -0.3, 0.72, 0.02, -0.75);
  } else {
    part(P.leg, i * 2, 0.11, 0.68, 0, swing);
    part(P.leg, i * 2 + 1, -0.11, 0.68, 0, -swing);
  }
  const holding = st.spear > 0;
  const ra = Number.isNaN(armR) ? (holding ? -0.45 : -swing * 0.8) : armR;
  part(P.arm, i * 2, 0.3, 1.38, 0, ra);
  part(P.arm, i * 2 + 1, -0.3, 1.38, 0, mounted ? -0.7 : swing * 0.8);
  if (holding) part(P.spear, i, 0.34, 1.0 + Math.abs(swing) * 0.05, 0.22, 0.06, 1, st.spear, 1);
  else P.spear.setMatrixAt(i, ZERO);
}

function hideHuman(P: Pools, i: number) {
  P.torso.setMatrixAt(i, ZERO);
  P.head.setMatrixAt(i, ZERO);
  P.hat.setMatrixAt(i, ZERO);
  P.spear.setMatrixAt(i, ZERO);
  for (let k = 0; k < 2; k++) {
    P.leg.setMatrixAt(i * 2 + k, ZERO);
    P.arm.setMatrixAt(i * 2 + k, ZERO);
  }
}

const HORSE_OFF = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];
function horse(P: Pools, i: number, x: number, y: number, z: number, heading: number, phase: number, amp: number) {
  _base.compose(_v.set(x, y + Math.abs(Math.sin(phase)) * 0.06 * amp, z), _q.setFromAxisAngle(UP, heading), _one);
  P.horse.setMatrixAt(i, _base);
  part(P.cloth, i, 0, 1.06, -0.02, 0);
  for (let k = 0; k < 4; k++) {
    part(P.horseLeg, i * 4 + k, k % 2 ? -0.21 : 0.21, 0.98, k < 2 ? 0.52 : -0.55, Math.sin(phase + HORSE_OFF[k]) * 0.55 * amp);
  }
}
function hideHorse(P: Pools, i: number) {
  P.horse.setMatrixAt(i, ZERO);
  P.cloth.setMatrixAt(i, ZERO);
  for (let k = 0; k < 4; k++) P.horseLeg.setMatrixAt(i * 4 + k, ZERO);
}

function flagAt(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, heading: number, s: number) {
  _base.compose(_v.set(x, y, z), _q.setFromAxisAngle(UP, heading + Math.PI / 2), _s.set(s, s, s));
  mesh.setMatrixAt(i, _base);
}

// ------------------------------------------------------------------ agents

interface Walker {
  x: number;
  z: number;
  y: number;
  heading: number;
  phase: number;
  speed: number;
}

/** Walk towards a point; returns the remaining distance. */
function walkTo(a: Walker, tx: number, tz: number, maxSpeed: number, dt: number, turn = 7) {
  const dx = tx - a.x;
  const dz = tz - a.z;
  const d = Math.hypot(dx, dz);
  if (d > 0.12) {
    const sp = Math.min(maxSpeed, d * 3.2);
    a.speed += (sp - a.speed) * Math.min(1, dt * 6);
    const step = Math.min(d, a.speed * dt);
    a.x += (dx / d) * step;
    a.z += (dz / d) * step;
    a.heading += angDiff(a.heading, Math.atan2(dx, dz)) * Math.min(1, dt * turn);
    a.phase += step * 3.4;
  } else a.speed += (0 - a.speed) * Math.min(1, dt * 8);
  return d;
}

interface Follower extends Walker {
  style: Style;
  back: number;
  side: number;
  mounted: boolean;
  horse: number;
  seed: number;
}

interface PatrolAgent extends Walker {
  def: (typeof PATROLS)[number];
  index: number;
  wp: number;
  mode: 'patrol' | 'alert' | 'chase' | 'return';
  timer: number;
  cooldown: number;
  active: boolean;
  foot: (Walker & { ox: number; oz: number })[];
}

interface Villager extends Walker {
  style: Style;
  hx: number;
  hz: number;
  r: number;
  tx: number;
  tz: number;
  wait: number;
  farmer: boolean;
  seed: number;
}

interface Animal extends Walker {
  hx: number;
  hz: number;
  tx: number;
  tz: number;
  wait: number;
  flee: number;
  deer: boolean;
  scale: number;
}

interface Cart {
  path: [number, number][];
  lens: number[];
  total: number;
  s: number;
  dir: 1 | -1;
  x: number;
  z: number;
  heading: number;
  phase: number;
  needs: string | null;
}

function makeArmy(): Follower[] {
  const out: Follower[] = [];
  const add = (style: Style, back: number, side: number, mounted = false, horseSlot = -1) =>
    out.push({ x: 0, z: 0, y: 0, heading: 0, phase: Math.random() * 6, speed: 0, style, back, side, mounted, horse: horseSlot, seed: Math.random() * 100 });
  add(ST_KNIGHT, 2.7, 1.5, true, HORSE_KNIGHT0);
  add(ST_KNIGHT, 2.7, -1.5, true, HORSE_KNIGHT0 + 1);
  add(ST_BEARER, 4.0, 0.55);
  add(ST_BISHOP, 4.0, -0.55);
  for (let i = 0; i < 10; i++) {
    const row = Math.floor((i + 1) / 3);
    const col = (i + 1) % 3;
    add(i % 3 === 1 ? ST_PAWN2 : ST_PAWN, 5.5 + row * 1.3, (col - 1) * 1.05 + (row % 2 ? 0.2 : -0.2));
  }
  return out;
}

function makePatrols(): PatrolAgent[] {
  return PATROLS.map((def, index) => {
    const [x, z] = def.path[0];
    const foot = [[0.95, -2.0], [-0.95, -2.0], [0.95, -3.6], [-0.95, -3.6]].map(([ox, oz]) => ({ x: x + ox, z: z + oz, y: 0, heading: 0, phase: Math.random() * 6, speed: 0, ox, oz }));
    return { def, index, x, z, y: 0, heading: 0, phase: 0, speed: 0, wp: 1, mode: 'patrol' as const, timer: 0, cooldown: 0, active: false, foot };
  });
}

function makeVillagers(): Villager[] {
  const rnd = mulberry(333);
  const out: Villager[] = [];
  const add = (hx: number, hz: number, r: number, farmer: boolean) => {
    const hatless = rnd() < 0.35;
    const style = S(VILLAGER_TUNICS[Math.floor(rnd() * VILLAGER_TUNICS.length)], '#5a4a3a', farmer ? '#d6b85a' : '#7a5a3a', hatless ? 0 : farmer ? 1.7 : 1.15, farmer ? 0.5 : 0.75, 0, 0.9 + rnd() * 0.14);
    const a = rnd() * TAU;
    const x = hx + Math.sin(a) * r * rnd();
    const z = hz + Math.cos(a) * r * rnd();
    out.push({ x, z, y: 0, heading: rnd() * TAU, phase: rnd() * 6, speed: 0, style, hx, hz, r, tx: x, tz: z, wait: rnd() * 4, farmer, seed: rnd() * 100 });
  };
  const at = (id: string) => LOCATIONS.find((l) => l.id === id)!.pos;
  for (let i = 0; i < 6; i++) add(at('aurelia')[0], at('aurelia')[1] - 10, 5, false);
  for (let i = 0; i < 6; i++) add(at('millbrook')[0], at('millbrook')[1], 6, false);
  for (let i = 0; i < 5; i++) add(at('hollowmere')[0], at('hollowmere')[1], 5.5, false);
  for (let i = 0; i < 6; i++) {
    const f = FIELDS[i % FIELDS.length];
    add(f[0], f[1], Math.min(f[2], f[3]) * 0.42, true);
  }
  add(at('shrine')[0] + 5, at('shrine')[1] - 4, 2.5, false);
  return out.slice(0, N_VILL);
}

function makeAnimals(): Animal[] {
  const rnd = mulberry(444);
  const out: Animal[] = [];
  const flock = (hx: number, hz: number, n: number, deer: boolean) => {
    for (let i = 0; i < n; i++) {
      const x = hx + (rnd() - 0.5) * 10;
      const z = hz + (rnd() - 0.5) * 10;
      out.push({ x, z, y: 0, heading: rnd() * TAU, phase: rnd() * 6, speed: 0, hx, hz, tx: x, tz: z, wait: rnd() * 5, flee: 0, deer, scale: 0.85 + rnd() * 0.3 });
    }
  };
  flock(34, 72, 6, false);
  flock(-8, 62, 6, false);
  flock(-52, 66, 5, false);
  flock(58, 52, 5, false);
  flock(-74, 24, 3, true);
  flock(4, 14, 3, true);
  flock(-14, -30, 3, true);
  flock(-48, -22, 3, true);
  return out;
}

function makeCarts(): Cart[] {
  const mk = (path: [number, number][], needs: string | null, s0: number): Cart => {
    const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
    return { path, lens, total: lens.reduce((a, b) => a + b, 0), s: s0, dir: 1, x: path[0][0], z: path[0][1], heading: 0, phase: 0, needs };
  };
  return [
    mk([[0.9, 74], [0.9, 70], [16, 63], [26, 59.6]], null, 6),
    mk([[-12, 54], [-1, 69], [-0.9, 74]], null, 2),
  ];
}

const _cartPos = { x: 0, z: 0, dx: 0, dz: 1 };
function cartPoint(c: Cart, s: number) {
  let rest = clamp(s, 0, c.total);
  for (let i = 0; i < c.lens.length; i++) {
    if (rest <= c.lens[i] || i === c.lens.length - 1) {
      const f = rest / c.lens[i];
      const a = c.path[i];
      const b = c.path[i + 1];
      _cartPos.x = a[0] + (b[0] - a[0]) * f;
      _cartPos.z = a[1] + (b[1] - a[1]) * f;
      _cartPos.dx = (b[0] - a[0]) / c.lens[i];
      _cartPos.dz = (b[1] - a[1]) / c.lens[i];
      return _cartPos;
    }
    rest -= c.lens[i];
  }
  return _cartPos;
}

function inSafeZone(x: number, z: number) {
  for (const l of LOCATIONS) {
    if (l.kind === 'stronghold') continue;
    if (Math.hypot(x - l.pos[0], z - l.pos[1]) < l.radius + 3) return true;
  }
  return false;
}

// ------------------------------------------------------------------ component

export function Actors() {
  const chapter = useCampaign((s) => s.chapter);
  const defeated = useCampaign((s) => s.defeatedPatrols);
  const opened = useCampaign((s) => s.openedChests);
  const battlesWon = useCampaign((s) => s.battlesWon);
  const battlesLost = useCampaign((s) => s.battlesLost);
  const locations = useCampaign((s) => s.locations);
  const live = useRef({ chapter, defeated, opened, battlesWon, battlesLost, locations });
  live.current = { chapter, defeated, opened, battlesWon, battlesLost, locations };

  const geo = useMemo(
    () => ({
      torso: torsoGeo(), head: headGeo(), hat: hatGeo(), leg: limbGeo(0.13, 0.68, 0.15), arm: limbGeo(0.1, 0.58, 0.1), spear: spearGeo(),
      horse: horseGeo(), horseLeg: limbGeo(0.12, 0.98, 0.13), cloth: new THREE.BoxGeometry(0.8, 0.62, 1.0), sheep: sheepGeo(), deer: deerGeo(),
      cart: cartGeo(), chest: chestGeo(), flag: makeFlagGeometry(),
    }),
    [],
  );
  const mat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), []);
  const plain = useMemo(() => new THREE.MeshLambertMaterial({ flatShading: true }), []);
  const goldFlag = useMemo(() => makeFlagMaterial('#f2bb3c'), []);
  const redFlag = useMemo(() => makeFlagMaterial('#b3161a'), []);

  const refs = useRef<Partial<Pools>>({});
  const sheepRef = useRef<THREE.InstancedMesh>(null);
  const deerRef = useRef<THREE.InstancedMesh>(null);
  const cartRef = useRef<THREE.InstancedMesh>(null);
  const chestRef = useRef<THREE.InstancedMesh>(null);
  const beamRef = useRef<THREE.InstancedMesh>(null);
  const coinRef = useRef<THREE.InstancedMesh>(null);
  const goldFlagRef = useRef<THREE.InstancedMesh>(null);
  const redFlagRef = useRef<THREE.InstancedMesh>(null);

  const sim = useMemo(() => {
    const army = makeArmy();
    const patrols = makePatrols();
    W.patrols = patrols.map((p) => ({ id: p.def.id, x: p.x, z: p.z, active: false, alert: 0 }));
    return {
      army,
      patrols,
      villagers: makeVillagers(),
      animals: makeAnimals(),
      carts: makeCarts(),
      coins: Array.from({ length: N_COINS }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, life: 0 })),
      picked: new Set<string>(),
      placed: false,
      barkIn: 5 + Math.random() * 4,
      barkWho: -1,
      barkBubble: null as Bubble | null,
      marchIn: 3,
      enemyBubble: null as Bubble | null,
      enemyWho: -1,
    };
  }, []);

  // one-off instance colours
  useLayoutEffect(() => {
    const P = refs.current as Pools;
    if (!P.torso) return;
    const paint = (i: number, st: Style) => {
      P.torso.setColorAt(i, _c.set(st.tunic));
      P.head.setColorAt(i, _c.set(st.skin));
      P.hat.setColorAt(i, _c.set(st.hat));
      P.spear.setColorAt(i, _c.set('#ffffff'));
      for (let k = 0; k < 2; k++) {
        P.leg.setColorAt(i * 2 + k, _c.set(st.legs));
        P.arm.setColorAt(i * 2 + k, _c.set(st.tunic).multiplyScalar(0.8));
      }
    };
    sim.army.forEach((f, i) => paint(ARMY0 + i, f.style));
    sim.patrols.forEach((_, p) => {
      for (let k = 0; k < PATROL_SIZE; k++) paint(PATROL0 + p * PATROL_SIZE + k, k === 0 ? ST_DOM_RIDER : ST_DOM);
    });
    NPCS.forEach((n, i) => paint(NPC0 + i, NPC_STYLE[n.id] ?? ST_PAWN2));
    sim.villagers.forEach((v, i) => paint(VILL0 + i, v.style));
    for (let i = 0; i < N_CARTS; i++) paint(DRIVER0 + i, S('#8a5a3a', '#5a4a3a', '#d6b85a', 1.7, 0.5));
    const horseTint = (i: number, body: string, cloth: string) => {
      P.horse.setColorAt(i, _c.set(body));
      P.cloth.setColorAt(i, _c.set(cloth));
      for (let k = 0; k < 4; k++) P.horseLeg.setColorAt(i * 4 + k, _c.set(body).multiplyScalar(0.8));
    };
    horseTint(HORSE_KNIGHT0, '#a8763a', '#e2b84a');
    horseTint(HORSE_KNIGHT0 + 1, '#d9d2c2', '#e2b84a');
    for (let p = 0; p < PATROLS.length; p++) horseTint(HORSE_PATROL0 + p, '#2a2428', '#8e1414');
    for (let i = 0; i < N_CARTS; i++) horseTint(HORSE_CART0 + i, i ? '#7a5a3a' : '#b8a888', '#5a4028');
    for (const m of [P.torso, P.head, P.hat, P.spear, P.leg, P.arm, P.horse, P.cloth, P.horseLeg]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    if (sheepRef.current && deerRef.current) {
      let si = 0;
      let di = 0;
      for (const a of sim.animals) {
        if (a.deer) deerRef.current.setColorAt(di++, _c.setScalar(0.85 + (a.scale - 0.85)));
        else sheepRef.current.setColorAt(si++, _c.setScalar(0.85 + (a.scale - 0.85) * 0.5));
      }
      if (sheepRef.current.instanceColor) sheepRef.current.instanceColor.needsUpdate = true;
      if (deerRef.current.instanceColor) deerRef.current.instanceColor.needsUpdate = true;
    }
  }, [sim]);

  useFrame((_, rawDt) => {
    const P = refs.current as Pools;
    if (!P.torso || !P.horseLeg || !P.cloth) return;
    const dt = W.paused ? 0 : Math.min(rawDt, 0.05);
    const t = W.clock;
    const h = W.hero;
    const L = live.current;

    // ---------------- the army column
    const army = sim.army;
    if (!sim.placed) {
      sim.placed = true;
      for (const f of army) {
        const tp = trailPoint(f.back);
        f.x = tp.x - tp.dz * f.side;
        f.z = tp.z + tp.dx * f.side;
        f.heading = h.heading;
      }
    }
    const heroMoving = h.speed > 0.6;
    for (let i = 0; i < army.length; i++) {
      const f = army[i];
      const tp = trailPoint(f.back);
      const tx = tp.x - tp.dz * f.side;
      const tz = tp.z + tp.dx * f.side;
      const d0 = Math.hypot(tx - f.x, tz - f.z);
      if (d0 > 45) {
        f.x = tx;
        f.z = tz;
        f.heading = h.heading;
      } else if (dt > 0) {
        const d = walkTo(f, tx, tz, 13.5, dt);
        if (d <= 0.12 && !heroMoving) {
          // idle: glance about, shift weight
          const look = Math.atan2(tp.dx, tp.dz) + Math.sin(t * 0.45 + f.seed) * 0.7 * Math.max(0, Math.sin(t * 0.13 + f.seed * 2));
          f.heading += angDiff(f.heading, look) * Math.min(1, dt * 2);
        }
      }
      f.y = groundY(f.x, f.z);
      const moving = f.speed > 0.4;
      const swing = moving ? Math.sin(f.phase) * clamp(0.3 + f.speed * 0.06, 0, 0.95) : 0;
      const idleBob = moving ? Math.abs(Math.sin(f.phase)) * 0.05 : Math.sin(t * 1.3 + f.seed) * 0.012;
      if (f.mounted) {
        horse(P, f.horse, f.x, f.y, f.z, f.heading, f.phase * 0.55, moving ? clamp(f.speed / 6, 0.3, 1.2) : 0);
        human(P, f.style, ARMY0 + i, f.x, f.y + idleBob, f.z, f.heading, 0, true, NaN);
      } else {
        const tilt = moving ? 0.06 + f.speed * 0.012 : Math.sin(t * 0.7 + f.seed) * 0.02;
        human(P, f.style, ARMY0 + i, f.x, f.y + idleBob, f.z, f.heading, swing, false, NaN, tilt);
      }
      if (f.style === ST_BEARER && goldFlagRef.current) flagAt(goldFlagRef.current, 0, f.x + Math.cos(f.heading) * 0.34 * f.style.scale, f.y + 3.05, f.z - Math.sin(f.heading) * 0.34 * f.style.scale + 0.0, f.heading, 1.0);
    }

    // ---------------- soldier chatter
    if (dt > 0) {
      sim.barkIn -= dt;
      if (sim.barkIn <= 0 || W.forceBark) {
        W.forceBark = false;
        sim.barkIn = 9 + Math.random() * 9;
        const who = 4 + Math.floor(Math.random() * 10);
        const f = army[who];
        let patrolNear = false;
        for (const p of W.patrols) if (p.active && Math.hypot(p.x - h.x, p.z - h.z) < 30) patrolNear = true;
        const line = chooseBark({
          moving: heroMoving, galloping: h.gallop && h.speed > 9, biome: h.biome, night: tod.night > 0.7, dusk: W.time > 17 && W.time < 19.5, wet: h.wet,
          battlesWon: L.battlesWon, battlesLost: L.battlesLost, locations: L.locations, patrolNear,
        });
        sim.barkWho = who;
        sim.barkBubble = say(line, f.x, f.y + 2.5, f.z, false, 3.4 + line.length * 0.035);
        speak(line, { role: 'soldier', volume: 0.75 });
      }
      if (sim.barkBubble && sim.barkWho >= 0 && sim.barkBubble.until > t && !sim.barkBubble.enemy) {
        const f = army[sim.barkWho];
        sim.barkBubble.x = f.x;
        sim.barkBubble.y = f.y + 2.5;
        sim.barkBubble.z = f.z;
      }
      sim.marchIn -= dt;
      if (sim.marchIn <= 0) {
        sim.marchIn = 7 + Math.random() * 5;
        if (heroMoving) shout('march', 0.22);
      }
    }

    // ---------------- Dominion patrols
    const heroSafe = inSafeZone(h.x, h.z);
    for (let pi = 0; pi < sim.patrols.length; pi++) {
      const p = sim.patrols[pi];
      const view = W.patrols[pi];
      const active = p.def.fromChapter <= L.chapter && !L.defeated.includes(p.def.id);
      const base = PATROL0 + pi * PATROL_SIZE;
      if (!active) {
        if (p.active || !view.active) {
          for (let k = 0; k < PATROL_SIZE; k++) hideHuman(P, base + k);
          hideHorse(P, HORSE_PATROL0 + pi);
          if (redFlagRef.current) redFlagRef.current.setMatrixAt(pi, ZERO);
        }
        p.active = false;
        view.active = false;
        view.alert = 0;
        continue;
      }
      p.active = true;
      const dh = Math.hypot(h.x - p.x, h.z - p.z);
      if (dt > 0) {
        p.cooldown -= dt;
        const wp = p.def.path[p.wp];
        if (p.mode === 'patrol') {
          if (walkTo(p, wp[0], wp[1], p.def.speed, dt, 3) < 1) p.wp = (p.wp + 1) % p.def.path.length;
          if (dh < 14 && p.cooldown <= 0 && W.age > 4 && !heroSafe && !patrolGrace()) {
            p.mode = 'alert';
            p.timer = 1.0;
            const line = TAUNTS[Math.floor(Math.random() * TAUNTS.length)];
            sim.enemyBubble = say(line, p.x, p.y + 3.4, p.z, true, 3.6);
            sim.enemyWho = pi;
            speak(line, { role: 'dominion', volume: 0.9, polite: false });
            shout('horn', 0.35);
          }
        } else if (p.mode === 'alert') {
          p.speed *= 0.9;
          p.heading += angDiff(p.heading, Math.atan2(h.x - p.x, h.z - p.z)) * Math.min(1, dt * 6);
          p.timer -= dt;
          if (p.timer <= 0) {
            p.mode = 'chase';
            p.timer = 11;
          }
        } else if (p.mode === 'chase') {
          p.timer -= dt;
          walkTo(p, h.x, h.z, inWater(p.x, p.z) ? 5 : 10, dt, 4);
          if (dh < 2.5) {
            p.mode = 'return';
            p.cooldown = 12;
            useCampaign.getState().engagePatrol(p.def.id);
          } else if (p.timer <= 0 || dh > 36 || heroSafe || patrolGrace()) {
            p.mode = 'return';
            p.cooldown = 8;
            const line = GIVE_UP[Math.floor(Math.random() * GIVE_UP.length)];
            sim.enemyBubble = say(line, p.x, p.y + 3.4, p.z, true, 3.2);
            sim.enemyWho = pi;
            speak(line, { role: 'dominion', volume: 0.7 });
          }
        } else if (walkTo(p, wp[0], wp[1], 5.5, dt, 3) < 1.5) p.mode = 'patrol';
        const rr = resolveCollision(p.x, p.z, 0.6);
        p.x = clamp(rr.x, -HALF, HALF);
        p.z = clamp(rr.z, -HALF, HALF);
      }
      p.y = groundY(p.x, p.z);
      view.x = p.x;
      view.z = p.z;
      view.active = true;
      view.alert = p.mode === 'alert' || p.mode === 'chase' ? 1 : 0;
      const pm = p.speed > 0.4;
      horse(P, HORSE_PATROL0 + pi, p.x, p.y, p.z, p.heading, p.phase * 0.55, pm ? clamp(p.speed / 6, 0.4, 1.3) : 0);
      human(P, ST_DOM_RIDER, base, p.x, p.y + (pm ? Math.abs(Math.sin(p.phase * 0.55)) * 0.05 : 0), p.z, p.heading, 0, true, NaN);
      if (redFlagRef.current) flagAt(redFlagRef.current, pi, p.x + Math.cos(p.heading) * 0.36, p.y + 3.75, p.z - Math.sin(p.heading) * 0.36, p.heading, 1.0);
      const sn = Math.sin(p.heading);
      const cs = Math.cos(p.heading);
      for (let k = 0; k < p.foot.length; k++) {
        const f = p.foot[k];
        const tx = p.x + cs * f.ox + sn * f.oz;
        const tz = p.z - sn * f.ox + cs * f.oz;
        if (Math.hypot(tx - f.x, tz - f.z) > 30) {
          f.x = tx;
          f.z = tz;
        } else if (dt > 0) walkTo(f, tx, tz, 10.5, dt);
        f.y = groundY(f.x, f.z);
        const fm = f.speed > 0.4;
        if (!fm && dt > 0) f.heading += angDiff(f.heading, p.heading) * Math.min(1, dt * 3);
        human(P, ST_DOM, base + 1 + k, f.x, f.y + (fm ? Math.abs(Math.sin(f.phase)) * 0.05 : 0), f.z, f.heading, fm ? Math.sin(f.phase) * clamp(0.3 + f.speed * 0.06, 0, 0.95) : 0, false, NaN, fm ? 0.08 : 0);
      }
      if (sim.enemyBubble && sim.enemyWho === pi && sim.enemyBubble.until > t && sim.enemyBubble.enemy) {
        sim.enemyBubble.x = p.x;
        sim.enemyBubble.y = p.y + 3.4;
        sim.enemyBubble.z = p.z;
      }
    }

    // ---------------- named characters
    for (let i = 0; i < NPCS.length; i++) {
      const n = NPCS[i];
      const st = NPC_STYLE[n.id] ?? ST_PAWN2;
      const d = Math.hypot(h.x - n.pos[0], h.z - n.pos[1]);
      const face = d < 14 ? Math.atan2(h.x - n.pos[0], h.z - n.pos[1]) : i * 1.3;
      const wave = d < 7 && d > 4.2 ? -2.6 + Math.sin(t * 7) * 0.35 : NaN;
      human(P, st, NPC0 + i, n.pos[0], groundY(n.pos[0], n.pos[1]) + Math.sin(t * 1.2 + i) * 0.012, n.pos[1], face, 0, false, wave, Math.sin(t * 0.6 + i * 2) * 0.025);
    }

    // ---------------- villagers and farmers
    for (let i = 0; i < sim.villagers.length; i++) {
      const v = sim.villagers[i];
      let arm = NaN;
      if (dt > 0) {
        if (v.wait > 0) {
          v.wait -= dt;
          v.speed *= 0.8;
          if (v.wait <= 0) {
            const a = Math.random() * TAU;
            const r = v.r * Math.sqrt(Math.random());
            v.tx = v.hx + Math.sin(a) * r;
            v.tz = v.hz + Math.cos(a) * r;
          }
        } else {
          const d = walkTo(v, v.tx, v.tz, v.farmer ? 1.1 : 1.5, dt, 5);
          const rr = resolveCollision(v.x, v.z, 0.35);
          v.x = rr.x;
          v.z = rr.z;
          if (d < 0.3) v.wait = v.farmer ? 4 + Math.random() * 6 : 1 + Math.random() * 5;
        }
      }
      const moving = v.speed > 0.3 && v.wait <= 0;
      if (!moving && v.farmer) arm = -1.1 + Math.sin(t * 3.2 + v.seed) * 0.8;
      v.y = groundY(v.x, v.z);
      human(P, v.style, VILL0 + i, v.x, v.y, v.z, v.heading, moving ? Math.sin(v.phase) * 0.5 : 0, false, arm, !moving && v.farmer ? 0.22 : 0);
    }

    // ---------------- sheep and deer
    let si = 0;
    let di = 0;
    for (let i = 0; i < sim.animals.length; i++) {
      const a = sim.animals[i];
      if (dt > 0) {
        const dh = Math.hypot(h.x - a.x, h.z - a.z);
        const fear = a.deer ? 12 : 6.5;
        if (dh < fear && h.speed > 1) {
          a.flee = a.deer ? 2.6 : 1.6;
          const away = Math.atan2(a.x - h.x, a.z - h.z) + (Math.random() - 0.5) * 0.9;
          a.tx = clamp(a.x + Math.sin(away) * 22, -HALF, HALF);
          a.tz = clamp(a.z + Math.cos(away) * 22, -HALF, HALF);
          a.wait = 0;
        }
        if (a.flee > 0) {
          a.flee -= dt;
          walkTo(a, a.tx, a.tz, a.deer ? 11 : 6, dt, 8);
          if (a.flee <= 0) a.wait = 2 + Math.random() * 3;
        } else if (a.wait > 0) {
          a.wait -= dt;
          a.speed *= 0.85;
          if (a.wait <= 0) {
            const far = Math.hypot(a.x - a.hx, a.z - a.hz) > 16;
            const ang = Math.random() * TAU;
            a.tx = far ? a.hx + Math.sin(ang) * 5 : a.x + Math.sin(ang) * (2 + Math.random() * 4);
            a.tz = far ? a.hz + Math.cos(ang) * 5 : a.z + Math.cos(ang) * (2 + Math.random() * 4);
          }
        } else if (walkTo(a, a.tx, a.tz, a.deer ? 2.2 : 1.0, dt, 4) < 0.4) a.wait = 2 + Math.random() * 7;
        if (inWater(a.x, a.z)) {
          a.tx = a.hx;
          a.tz = a.hz;
        }
      }
      a.y = groundY(a.x, a.z);
      const run = a.speed > 2.5;
      const hop = run ? Math.abs(Math.sin(a.phase * (a.deer ? 0.35 : 0.6))) * (a.deer ? 0.55 : 0.22) : 0;
      const graze = !run && a.wait > 0 && Math.sin(t * 0.4 + i) > 0 ? 0.22 : 0;
      _e.set(graze - (run ? 0.08 : 0), a.heading, Math.sin(a.phase * 0.5) * (a.speed > 0.2 ? 0.05 : 0), 'YXZ');
      _base.compose(_v.set(a.x, a.y + hop, a.z), _q.setFromEuler(_e), _s.set(a.scale, a.scale, a.scale));
      if (a.deer) deerRef.current?.setMatrixAt(di++, _base);
      else sheepRef.current?.setMatrixAt(si++, _base);
    }

    // ---------------- carts on the royal road
    for (let i = 0; i < sim.carts.length; i++) {
      const c = sim.carts[i];
      const blocked = Math.hypot(h.x - c.x, h.z - c.z) < 3.2;
      if (dt > 0 && !blocked) {
        c.s += c.dir * 2.1 * dt;
        c.phase += 2.1 * dt * 3.4;
        if (c.s >= c.total) {
          c.s = c.total;
          c.dir = -1;
        } else if (c.s <= 0) {
          c.s = 0;
          c.dir = 1;
        }
      }
      const cp = cartPoint(c, c.s);
      c.x = cp.x;
      c.z = cp.z;
      const want = Math.atan2(cp.dx * c.dir, cp.dz * c.dir);
      c.heading += angDiff(c.heading, want) * Math.min(1, (dt || 0.016) * 2.5);
      const y = groundY(c.x, c.z);
      horse(P, HORSE_CART0 + i, c.x, y, c.z, c.heading, c.phase * 0.55, blocked ? 0 : 0.55);
      _base.compose(_v.set(c.x, y, c.z), _q.setFromAxisAngle(UP, c.heading), _one);
      cartRef.current?.setMatrixAt(i, _base);
      human(P, ST_PAWN2, DRIVER0 + i, c.x - Math.sin(c.heading) * 1.25, y + 0.42, c.z - Math.cos(c.heading) * 1.25, c.heading, 0, true, -0.9);
    }

    // ---------------- treasure
    const chests = chestRef.current;
    const beams = beamRef.current;
    if (chests && beams) {
      for (let i = 0; i < CHESTS.length; i++) {
        const c = CHESTS[i];
        const gone = sim.picked.has(c.id) || L.opened.includes(c.id);
        if (gone) {
          chests.setMatrixAt(i, ZERO);
          beams.setMatrixAt(i, ZERO);
          continue;
        }
        const y = groundY(c.pos[0], c.pos[1]);
        const sc = 1 + Math.sin(t * 3 + i) * 0.04;
        _base.compose(_v.set(c.pos[0], y + 0.05 + Math.abs(Math.sin(t * 2 + i)) * 0.08, c.pos[1]), _q.setFromAxisAngle(UP, i * 1.1 + Math.sin(t * 0.8 + i) * 0.15), _s.set(sc, sc, sc));
        chests.setMatrixAt(i, _base);
        _base.compose(_v.set(c.pos[0], y + 7, c.pos[1]), _q.identity(), _s.set(1, 1, 1));
        beams.setMatrixAt(i, _base);
        if (dt > 0 && Math.hypot(h.x - c.pos[0], h.z - c.pos[1]) < 2.0) {
          sim.picked.add(c.id);
          for (const coin of sim.coins) {
            const a = Math.random() * TAU;
            const sp = 1.5 + Math.random() * 3.5;
            coin.x = c.pos[0];
            coin.y = y + 0.6;
            coin.z = c.pos[1];
            coin.vx = Math.sin(a) * sp;
            coin.vz = Math.cos(a) * sp;
            coin.vy = 5 + Math.random() * 5;
            coin.life = 1.6 + Math.random() * 0.6;
          }
          shout('cheer', 0.4);
          useCampaign.getState().openChest(c.id);
        }
      }
      chests.instanceMatrix.needsUpdate = true;
      beams.instanceMatrix.needsUpdate = true;
      (beams.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(t * 2.5) * 0.07 + tod.night * 0.15;
    }
    const coins = coinRef.current;
    if (coins) {
      for (let i = 0; i < N_COINS; i++) {
        const c = sim.coins[i];
        if (c.life > 0) {
          c.life -= dt;
          c.vy -= 16 * dt;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.z += c.vz * dt;
          const gy = groundY(c.x, c.z) + 0.1;
          if (c.y < gy) {
            c.y = gy;
            c.vy = Math.abs(c.vy) * 0.45;
            c.vx *= 0.6;
            c.vz *= 0.6;
          }
          const sc = Math.min(1, c.life * 3);
          _e.set(t * 9 + i, t * 7 + i * 2, 0);
          _base.compose(_v.set(c.x, c.y, c.z), _q.setFromEuler(_e), _s.set(sc, sc, sc));
          coins.setMatrixAt(i, _base);
        } else coins.setMatrixAt(i, ZERO);
      }
      coins.instanceMatrix.needsUpdate = true;
    }

    for (const m of [P.torso, P.head, P.hat, P.spear, P.leg, P.arm, P.horse, P.cloth, P.horseLeg]) m.instanceMatrix.needsUpdate = true;
    if (sheepRef.current) sheepRef.current.instanceMatrix.needsUpdate = true;
    if (deerRef.current) deerRef.current.instanceMatrix.needsUpdate = true;
    if (cartRef.current) cartRef.current.instanceMatrix.needsUpdate = true;
    if (goldFlagRef.current) goldFlagRef.current.instanceMatrix.needsUpdate = true;
    if (redFlagRef.current) redFlagRef.current.instanceMatrix.needsUpdate = true;
  }, -1);

  const pool = (key: keyof Pools) => (m: THREE.InstancedMesh | null) => {
    if (m) refs.current[key] = m;
  };
  const nSheep = sim.animals.filter((a) => !a.deer).length;
  const nDeer = sim.animals.length - nSheep;

  return (
    <group>
      <instancedMesh ref={pool('torso')} args={[geo.torso, mat, HUMANS]} castShadow frustumCulled={false} />
      <instancedMesh ref={pool('head')} args={[geo.head, mat, HUMANS]} frustumCulled={false} />
      <instancedMesh ref={pool('hat')} args={[geo.hat, mat, HUMANS]} frustumCulled={false} />
      <instancedMesh ref={pool('leg')} args={[geo.leg, mat, HUMANS * 2]} castShadow frustumCulled={false} />
      <instancedMesh ref={pool('arm')} args={[geo.arm, mat, HUMANS * 2]} frustumCulled={false} />
      <instancedMesh ref={pool('spear')} args={[geo.spear, mat, HUMANS]} frustumCulled={false} />
      <instancedMesh ref={pool('horse')} args={[geo.horse, mat, HORSES]} castShadow frustumCulled={false} />
      <instancedMesh ref={pool('horseLeg')} args={[geo.horseLeg, mat, HORSES * 4]} castShadow frustumCulled={false} />
      <instancedMesh ref={pool('cloth')} args={[geo.cloth, plain, HORSES]} frustumCulled={false} />
      <instancedMesh ref={sheepRef} args={[geo.sheep, mat, nSheep]} castShadow frustumCulled={false} />
      <instancedMesh ref={deerRef} args={[geo.deer, mat, nDeer]} castShadow frustumCulled={false} />
      <instancedMesh ref={cartRef} args={[geo.cart, mat, N_CARTS]} castShadow frustumCulled={false} />
      <instancedMesh ref={chestRef} args={[geo.chest, mat, CHESTS.length]} castShadow frustumCulled={false} />
      <instancedMesh ref={beamRef} args={[undefined, undefined, CHESTS.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.18, 0.5, 14, 8, 1, true]} />
        <meshBasicMaterial color="#ffd66b" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={coinRef} args={[undefined, undefined, N_COINS]} frustumCulled={false}>
        <cylinderGeometry args={[0.13, 0.13, 0.04, 8]} />
        <meshBasicMaterial color="#ffd04a" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={goldFlagRef} args={[geo.flag, goldFlag, 1]} frustumCulled={false} />
      <instancedMesh ref={redFlagRef} args={[geo.flag, redFlag, PATROLS.length]} frustumCulled={false} />
    </group>
  );
}
