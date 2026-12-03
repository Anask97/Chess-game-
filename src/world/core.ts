/**
 * Shared, framework-free core of the overworld: deterministic terrain, biomes,
 * roads / river helpers, time of day, colliders and the mutable runtime state
 * that the simulation, the 3D view and the HUD all read.
 */
import * as THREE from 'three';
import { LOCATIONS, RIVER, ROADS, WORLD_HALF } from '../campaign/worldData';
import type { LocationStatus, WorldLocation } from '../campaign/types';

export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Shortest signed angle from a to b. */
export const angDiff = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(ix: number, iz: number) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function vnoise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm(x: number, z: number) {
  return vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 17, z * 2.1 + 31) * 0.3 + vnoise(x * 4.3 + 71, z * 4.3 + 53) * 0.15;
}

// ------------------------------------------------------------------ polylines

export interface Seg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  len: number;
}

function toSegs(lines: [number, number][][]): Seg[] {
  const out: Seg[] = [];
  for (const line of lines)
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      out.push({ ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az) });
    }
  return out;
}

export const ROAD_SEGS = toSegs(ROADS);
export const RIVER_SEGS = toSegs([RIVER]);

export function distSegs(segs: Seg[], x: number, z: number) {
  let best = 1e9;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const dx = s.bx - s.ax;
    const dz = s.bz - s.az;
    let t = ((x - s.ax) * dx + (z - s.az) * dz) / (s.len * s.len);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = s.ax + dx * t - x;
    const pz = s.az + dz * t - z;
    const d = px * px + pz * pz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export const roadDist = (x: number, z: number) => distSegs(ROAD_SEGS, x, z);
export const riverDist = (x: number, z: number) => distSegs(RIVER_SEGS, x, z);

/** The misty lake beside Hollowmere. */
export const LAKE = { x: -42, z: -10, r: 5.6 };

// ------------------------------------------------------------------ bridges

export interface Bridge {
  x: number;
  z: number;
  dx: number;
  dz: number;
  y: number;
  halfLen: number;
  halfW: number;
}

function findBridges(): Bridge[] {
  const out: Bridge[] = [];
  for (const r of ROAD_SEGS)
    for (const v of RIVER_SEGS) {
      const rx = r.bx - r.ax;
      const rz = r.bz - r.az;
      const vx = v.bx - v.ax;
      const vz = v.bz - v.az;
      const den = rx * vz - rz * vx;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((v.ax - r.ax) * vz - (v.az - r.az) * vx) / den;
      const u = ((v.ax - r.ax) * rz - (v.az - r.az) * rx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const x = r.ax + rx * t;
      const z = r.az + rz * t;
      if (out.some((b) => Math.hypot(b.x - x, b.z - z) < 6)) continue;
      out.push({ x, z, dx: rx / r.len, dz: rz / r.len, y: 0, halfLen: 7.2, halfW: 1.9 });
    }
  return out;
}
export const BRIDGES = findBridges();

// ------------------------------------------------------------------ biomes

export enum Biome {
  Farm = 0,
  Meadow = 1,
  Forest = 2,
  Moor = 3,
  Ash = 4,
  Snow = 5,
  Volcanic = 6,
}
export const BIOME_NAMES = ['farm', 'meadow', 'forest', 'moor', 'ash', 'snow', 'volcanic'] as const;

const SITES: [number, number, Biome, number][] = [
  [0, 76, Biome.Farm, 1.3], [-52, 70, Biome.Farm, 1], [52, 66, Biome.Farm, 1.2], [-90, 62, Biome.Farm, 1], [92, 60, Biome.Farm, 1],
  [-18, 50, Biome.Farm, 1], [24, 48, Biome.Farm, 1],
  [0, 18, Biome.Meadow, 1], [14, -4, Biome.Meadow, 1], [-6, -30, Biome.Meadow, 0.8], [-14, 24, Biome.Meadow, 0.8],
  [-64, 12, Biome.Forest, 1.4], [-90, 30, Biome.Forest, 1.2], [-44, 24, Biome.Forest, 1], [-86, -4, Biome.Forest, 1.1], [-40, -6, Biome.Forest, 0.9],
  [54, 14, Biome.Moor, 1.3], [88, 22, Biome.Moor, 1.2], [36, 20, Biome.Moor, 0.8], [84, -6, Biome.Moor, 1],
  [66, -36, Biome.Ash, 1.3], [42, -54, Biome.Ash, 1.1], [92, -66, Biome.Ash, 1.2], [36, -30, Biome.Ash, 0.8], [70, -84, Biome.Ash, 1],
  [-58, -48, Biome.Snow, 1.4], [-90, -34, Biome.Snow, 1.2], [-86, -82, Biome.Snow, 1.2], [-38, -66, Biome.Snow, 1], [-56, -90, Biome.Snow, 1],
  [0, -84, Biome.Volcanic, 1.7], [0, -104, Biome.Volcanic, 1.4], [-16, -92, Biome.Volcanic, 1], [18, -92, Biome.Volcanic, 1],
];

const _w = new Float32Array(7);
/** Soft biome weights (sum 1). The returned array is reused between calls. */
export function biomeWeights(x: number, z: number): Float32Array {
  const wx = x + (vnoise(x * 0.03 + 3, z * 0.03 + 11) - 0.5) * 26;
  const wz = z + (vnoise(x * 0.03 + 41, z * 0.03 + 7) - 0.5) * 26;
  _w.fill(0);
  let sum = 0;
  for (let i = 0; i < SITES.length; i++) {
    const s = SITES[i];
    const dx = wx - s[0];
    const dz = wz - s[1];
    const d2 = (dx * dx + dz * dz) / (s[3] * s[3]) + 4;
    const w = 1 / (d2 * d2 * d2);
    _w[s[2]] += w;
    sum += w;
  }
  for (let i = 0; i < 7; i++) _w[i] /= sum;
  return _w;
}

export function biomeAt(x: number, z: number): Biome {
  const w = biomeWeights(x, z);
  let best = 0;
  for (let i = 1; i < 7; i++) if (w[i] > w[best]) best = i;
  return best as Biome;
}

// ------------------------------------------------------------------ height

const lowAt = (x: number, z: number) => (vnoise(x * 0.013 + 5.3, z * 0.013 + 9.1) - 0.5) * 5;
const LOC_LOW = LOCATIONS.map((l) => lowAt(l.pos[0], l.pos[1]));
let _low = 0;
/** Returns the roughness factor near places and levels the ground under them (result in _low). */
function locFlat(x: number, z: number) {
  let f = 1;
  for (let i = 0; i < LOCATIONS.length; i++) {
    const l = LOCATIONS[i];
    const d = Math.hypot(x - l.pos[0], z - l.pos[1]);
    if (d > l.radius + 16) continue;
    const v = smooth(l.radius + 2, l.radius + 16, d);
    if (v < f) f = v;
    const k = 1 - smooth(l.radius + 1, l.radius + 13, d);
    _low += (LOC_LOW[i] - _low) * k;
  }
  return f;
}

function rawHeight(x: number, z: number, carve: boolean) {
  _low = lowAt(x, z);
  const lf = locFlat(x, z);
  const low = _low;
  const rd = roadDist(x, z);
  const rv = riverDist(x, z);
  const f = Math.min(lf, smooth(2, 9, rd), smooth(5, 12, rv));
  let h = low + (fbm(x * 0.05, z * 0.05) - 0.5) * 7.5 * f;
  const d = Math.max(Math.abs(x), Math.abs(z));
  if (d > 104) {
    const m = smooth(104, 150, d);
    const ridge = 1 - Math.abs(vnoise(x * 0.06, z * 0.06) * 2 - 1);
    h += Math.pow(m, 1.3) * (20 + ridge * 26 + vnoise(x * 0.17, z * 0.17) * 8);
  }
  if (carve) {
    const edge = 1 - smooth(100, 112, d);
    h -= 2.0 * (1 - smooth(2.4, 6.5, rv)) * edge;
    const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
    h -= 2.0 * (1 - smooth(LAKE.r - 1.5, LAKE.r + 2, ld));
  }
  return h;
}

for (const b of BRIDGES) b.y = rawHeight(b.x, b.z, false) + 0.3;

/** Terrain height (river bed included, bridges excluded). */
export const terrainH = (x: number, z: number) => rawHeight(x, z, true);

export function bridgeAt(x: number, z: number): Bridge | null {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    const rx = x - b.x;
    const rz = z - b.z;
    const along = rx * b.dx + rz * b.dz;
    const across = -rx * b.dz + rz * b.dx;
    if (Math.abs(along) < b.halfLen && Math.abs(across) < b.halfW) return b;
  }
  return null;
}

function deckY(b: Bridge, x: number, z: number) {
  const along = ((x - b.x) * b.dx + (z - b.z) * b.dz) / b.halfLen;
  return b.y + 0.45 * (1 - along * along);
}

/** Height something standing at (x,z) rests on: terrain or a bridge deck. */
export function groundY(x: number, z: number) {
  const h = rawHeight(x, z, true);
  const b = bridgeAt(x, z);
  return b ? Math.max(h, deckY(b, x, z)) : h;
}

/** Water surface height of the river near (x,z). */
export const waterY = (x: number, z: number) => rawHeight(x, z, false) - 0.85;

/** True when (x,z) is in the river or the lake and not on a bridge. */
export function inWater(x: number, z: number) {
  if (bridgeAt(x, z)) return false;
  if (riverDist(x, z) < 3.3 && Math.max(Math.abs(x), Math.abs(z)) < 106) return true;
  return Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r - 0.6;
}

// ------------------------------------------------------------------ colliders

interface Circle {
  x: number;
  z: number;
  r: number;
}
const CELL = 6;
const grid = new Map<number, Circle[]>();
const cellKey = (cx: number, cz: number) => (cx + 512) * 4096 + (cz + 512);

export function clearColliders() {
  grid.clear();
}
export function addCollider(x: number, z: number, r: number) {
  const k = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
  let list = grid.get(k);
  if (!list) grid.set(k, (list = []));
  list.push({ x, z, r });
}
const _res = { x: 0, z: 0 };
/** Push a circle of radius `rad` out of every collider. Returns a shared object. */
export function resolveCollision(x: number, z: number, rad: number) {
  const cx = Math.floor(x / CELL);
  const cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const list = grid.get(cellKey(cx + i, cz + j));
      if (!list) continue;
      for (let k = 0; k < list.length; k++) {
        const c = list[k];
        const dx = x - c.x;
        const dz = z - c.z;
        const min = c.r + rad;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          x = c.x + (dx / d) * min;
          z = c.z + (dz / d) * min;
        }
      }
    }
  _res.x = x;
  _res.z = z;
  return _res;
}

// ------------------------------------------------------------------ campaign helpers

export function defaultStatus(l: WorldLocation): LocationStatus {
  if (l.kind !== 'stronghold') return 'available';
  return l.id === 'thornfield' ? 'available' : 'locked';
}
export function statusOf(map: Record<string, LocationStatus> | undefined, l: WorldLocation): LocationStatus {
  return (map && map[l.id]) || defaultStatus(l);
}
export const LOC_BY_ID: Record<string, WorldLocation> = Object.fromEntries(LOCATIONS.map((l) => [l.id, l]));
export const shortName = (l: WorldLocation) => l.name.split(',')[0];

// ------------------------------------------------------------------ time of day

export interface Tod {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fog: THREE.Color;
  sun: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  /** 0 by day, 1 in deep night. */
  night: number;
  /** Direction towards the active light (sun or moon). */
  dir: THREE.Vector3;
  sunDir: THREE.Vector3;
}

interface Key {
  t: number;
  top: THREE.Color;
  hor: THREE.Color;
  sun: THREE.Color;
  si: number;
  hs: THREE.Color;
  hg: THREE.Color;
  hi: number;
  n: number;
}
const C = (h: string) => new THREE.Color(h);
const NIGHT = { top: C('#070b1e'), hor: C('#1a2444'), sun: C('#8fa8e8'), si: 0.75, hs: C('#3b4a80'), hg: C('#131420'), hi: 0.85, n: 1 };
const DAWN = { top: C('#35508f'), hor: C('#f0a070'), sun: C('#ffb27a'), si: 1.7, hs: C('#a9a0c0'), hg: C('#4a3a30'), hi: 0.8, n: 0.35 };
const DAY = { top: C('#2f6fc4'), hor: C('#b9d6ee'), sun: C('#fff1d6'), si: 2.6, hs: C('#cfe2ff'), hg: C('#5a5238'), hi: 0.95, n: 0 };
const DUSK = { top: C('#2a2a66'), hor: C('#f07a48'), sun: C('#ff9a5a'), si: 1.6, hs: C('#a58cb0'), hg: C('#402c2c'), hi: 0.75, n: 0.4 };
const KEYS: Key[] = [
  { t: 0, ...NIGHT }, { t: 4.8, ...NIGHT }, { t: 6.2, ...DAWN }, { t: 8, ...DAY }, { t: 16.8, ...DAY }, { t: 18.6, ...DUSK },
  { t: 20.2, ...NIGHT }, { t: 24, ...NIGHT },
];

export const tod: Tod = {
  skyTop: new THREE.Color(), skyHorizon: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), sunIntensity: 1,
  hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), hemiIntensity: 1, night: 0, dir: new THREE.Vector3(0, 1, 0),
  sunDir: new THREE.Vector3(0, 1, 0),
};

export function updateTod(hours: number) {
  const t = ((hours % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const f = smooth(a.t, b.t, t);
  tod.skyTop.copy(a.top).lerp(b.top, f);
  tod.skyHorizon.copy(a.hor).lerp(b.hor, f);
  tod.fog.copy(tod.skyHorizon).lerp(tod.skyTop, 0.25);
  tod.sun.copy(a.sun).lerp(b.sun, f);
  tod.hemiSky.copy(a.hs).lerp(b.hs, f);
  tod.hemiGround.copy(a.hg).lerp(b.hg, f);
  tod.hemiIntensity = lerp(a.hi, b.hi, f);
  tod.night = lerp(a.n, b.n, f);
  const ang = ((t - 6) / 12) * Math.PI;
  tod.sunDir.set(Math.cos(ang), Math.sin(ang), 0.42).normalize();
  const up = tod.sunDir.y;
  if (up >= 0) tod.dir.copy(tod.sunDir);
  else tod.dir.copy(tod.sunDir).multiplyScalar(-1);
  // keep the shadow light from grazing the ground
  if (tod.dir.y < 0.28) {
    tod.dir.y = 0.28;
    tod.dir.normalize();
  }
  tod.sunIntensity = lerp(a.si, b.si, f) * (0.35 + 0.65 * smooth(0, 0.22, Math.abs(up)));
}

// ------------------------------------------------------------------ runtime state

export interface Bubble {
  text: string;
  x: number;
  y: number;
  z: number;
  until: number;
  enemy: boolean;
}

export interface PatrolView {
  id: string;
  x: number;
  z: number;
  active: boolean;
  alert: number;
}

const TRAIL_N = 96;
const TRAIL_STEP = 0.5;

export const W = {
  hero: { x: 0, z: 78, y: 0, heading: Math.PI, speed: 0, gallop: false, lean: 0, phase: 0, wet: false, biome: Biome.Farm as Biome },
  cam: { yaw: 0, pitch: 0.42, dist: 14.5, lastDrag: -10 },
  input: { kx: 0, kz: 0, jx: 0, jz: 0, run: false, runToggle: false, target: null as { x: number; y: number; z: number } | null },
  /** Hours, 0..24. */
  time: 9.5,
  clock: 0,
  paused: false,
  moved: false,
  /** Seconds since the realm was entered. */
  age: 0,
  patrols: [] as PatrolView[],
  bubbles: [
    { text: '', x: 0, y: 0, z: 0, until: 0, enemy: false },
    { text: '', x: 0, y: 0, z: 0, until: 0, enemy: false },
    { text: '', x: 0, y: 0, z: 0, until: 0, enemy: false },
  ] as Bubble[],
  /** Bumped whenever a bubble's text changes so the HUD can re-render it. */
  bubbleRev: 0,
  /** What the hero can interact with right now: 'npc:<id>' / 'loc:<id>' / ''. */
  near: '',
  /** Test hook: make a soldier speak on the next frame. */
  forceBark: false,
  /** Set by the simulation: turns a screen point into a ride-to order. */
  pick: null as null | ((clientX: number, clientY: number) => void),
  /** Renderer counters of the last frame, for performance checks. */
  stats: null as null | (() => { calls: number; triangles: number }),
  trail: new Float32Array(TRAIL_N * 2),
  trailHead: 0,
  trailFrac: 0,
};

/** Fill the breadcrumb trail with a straight line behind the hero. */
export function resetTrail() {
  const h = W.hero;
  for (let i = 0; i < TRAIL_N; i++) {
    const k = ((W.trailHead - i + TRAIL_N) % TRAIL_N) * 2;
    W.trail[k] = h.x - Math.sin(h.heading) * i * TRAIL_STEP;
    W.trail[k + 1] = h.z - Math.cos(h.heading) * i * TRAIL_STEP;
  }
  W.trailFrac = 0;
}

/** Drop breadcrumbs as the hero moves. */
export function feedTrail() {
  const h = W.hero;
  const k = W.trailHead * 2;
  const d = Math.hypot(h.x - W.trail[k], h.z - W.trail[k + 1]);
  if (d > 30) {
    resetTrail();
    return;
  }
  if (d >= TRAIL_STEP) {
    W.trailHead = (W.trailHead + 1) % TRAIL_N;
    W.trail[W.trailHead * 2] = h.x;
    W.trail[W.trailHead * 2 + 1] = h.z;
    W.trailFrac = 0;
  } else W.trailFrac = d / TRAIL_STEP;
}

const _tp = { x: 0, z: 0, dx: 0, dz: 1 };
/** Point `dist` units behind the hero along his path, with the path direction there. Shared result object. */
export function trailPoint(dist: number) {
  const u = Math.max(0, dist / TRAIL_STEP - W.trailFrac);
  const i0 = Math.min(TRAIL_N - 2, Math.floor(u));
  const f = Math.min(1, u - i0);
  const a = ((W.trailHead - i0 + TRAIL_N) % TRAIL_N) * 2;
  const b = ((W.trailHead - i0 - 1 + TRAIL_N) % TRAIL_N) * 2;
  const t = W.trail;
  _tp.x = t[a] + (t[b] - t[a]) * f;
  _tp.z = t[a + 1] + (t[b + 1] - t[a + 1]) * f;
  let dx = t[a] - t[b];
  let dz = t[a + 1] - t[b + 1];
  const l = Math.hypot(dx, dz);
  if (l > 1e-4) {
    dx /= l;
    dz /= l;
  } else {
    dx = Math.sin(W.hero.heading);
    dz = Math.cos(W.hero.heading);
  }
  _tp.dx = dx;
  _tp.dz = dz;
  return _tp;
}

export function say(text: string, x: number, y: number, z: number, enemy = false, seconds = 3.6) {
  let slot = W.bubbles[0];
  for (const b of W.bubbles) if (b.until < slot.until) slot = b;
  slot.text = text;
  slot.x = x;
  slot.y = y;
  slot.z = z;
  slot.enemy = enemy;
  slot.until = W.clock + seconds;
  W.bubbleRev++;
  return slot;
}

export const HALF = WORLD_HALF;

/** Shared shader clock (seconds). */
export const timeUniform = { value: 0 };

/** Camera-to-hero segment (xz); trees close to it shrink so they never hide the King. */
export const duckUniforms = { uSegA: { value: new THREE.Vector2(0, 999) }, uSegB: { value: new THREE.Vector2(0, 999) } };

/** Camera position and hero position: landmark walls inside the cone between them are cut away. */
export const cutUniforms = { uCutA: { value: new THREE.Vector3(0, 999, 0) }, uCutB: { value: new THREE.Vector3(0, 999, 1) } };

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** Shader patch: discard fragments inside the cone between the camera and the King. */
export function injectCutaway(sh: Shader) {
  sh.uniforms.uCutA = cutUniforms.uCutA;
  sh.uniforms.uCutB = cutUniforms.uCutB;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCutPos;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       vec4 cutP = vec4(transformed, 1.0);
       #ifdef USE_INSTANCING
         cutP = instanceMatrix * cutP;
       #endif
       vCutPos = (modelMatrix * cutP).xyz;`,
    );
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCutPos;\nuniform vec3 uCutA;\nuniform vec3 uCutB;')
    .replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       vec3 cutAxis = uCutB - uCutA;
       float cutLen = length(cutAxis);
       cutAxis /= max(cutLen, 0.001);
       float cutT = dot(vCutPos - uCutA, cutAxis);
       float cutD = length(vCutPos - uCutA - cutAxis * cutT);
       if (cutT < cutLen - 0.6 && cutD < 2.6 + (cutLen - cutT) * 0.42) discard;`,
    );
}

/** Make a material see-through along the camera's line of sight to the King. */
export function addCutaway(m: THREE.Material) {
  m.onBeforeCompile = injectCutaway;
  return m;
}
