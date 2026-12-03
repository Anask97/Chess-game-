import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CHESTS, LOCATIONS, NPCS, RIVER, ROADS } from '../campaign/worldData';
import {
  BRIDGES, Biome, LAKE, TAU, addCollider, duckUniforms, biomeAt, biomeWeights, clamp, clearColliders, fbm, groundY, mulberry, riverDist, roadDist,
  smooth, terrainH, timeUniform, tod, vnoise, waterY, W,
} from './core';
import { Builder, type Glow } from './build';

// ------------------------------------------------------------------ ground

const SIZE = 330;
const SEG = 210;

const BIOME_COLORS = ['#8ea343', '#5c8a3a', '#2c4a24', '#757462', '#63534a', '#e4ebf2', '#221d26'].map((h) => new THREE.Color(h));
const BIOME_ALT = ['#b3a84a', '#6f9440', '#22381c', '#5f6654', '#463a38', '#c7d6e6', '#2e232c'].map((h) => new THREE.Color(h));
const DIRT = new THREE.Color('#8c7250');
const ROCK = new THREE.Color('#5d5a5c');
const SNOWCAP = new THREE.Color('#eef3f8');
const BED = new THREE.Color('#4a4a3a');

function groundColor(x: number, z: number, h: number, out: THREE.Color) {
  const w = biomeWeights(x, z);
  const n = fbm(x * 0.09 + 13, z * 0.09 + 29);
  const n2 = vnoise(x * 0.6, z * 0.6);
  out.setRGB(0, 0, 0);
  for (let i = 0; i < 7; i++) {
    const k = w[i];
    if (k < 0.004) continue;
    const a = BIOME_COLORS[i];
    const b = BIOME_ALT[i];
    const t = smooth(0.3, 0.7, n);
    out.r += (a.r + (b.r - a.r) * t) * k;
    out.g += (a.g + (b.g - a.g) * t) * k;
    out.b += (a.b + (b.b - a.b) * t) * k;
  }
  out.multiplyScalar(0.88 + n2 * 0.24);
  // glowing cracks in the volcanic waste
  if (w[Biome.Volcanic] > 0.5) {
    const crack = Math.abs(vnoise(x * 0.16 + 9, z * 0.16 + 3) - 0.5);
    if (crack < 0.018) out.setRGB(0.9, 0.22, 0.04);
  }
  const d = Math.max(Math.abs(x), Math.abs(z));
  if (d > 104) {
    const m = smooth(104, 122, d);
    out.lerp(ROCK, m * 0.9);
    out.lerp(SNOWCAP, smooth(24, 34, h + n * 8) * m);
  }
  const rv = riverDist(x, z);
  if (rv < 7) out.lerp(BED, (1 - smooth(3, 7, rv)) * 0.8);
  const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (ld < LAKE.r + 2.5) out.lerp(BED, (1 - smooth(LAKE.r - 1, LAKE.r + 2.5, ld)) * 0.8);
  const rd = roadDist(x, z);
  if (rd < 3.4) out.lerp(DIRT, (1 - smooth(1.2, 3.4, rd)) * (w[Biome.Snow] > 0.5 ? 0.45 : 0.75));
  for (let i = 0; i < LOCATIONS.length; i++) {
    const l = LOCATIONS[i];
    const dl = Math.hypot(x - l.pos[0], z - l.pos[1]);
    if (dl < l.radius + 1) {
      const dirt = l.kind === 'capital' ? 0.75 : l.kind === 'shrine' ? 0.15 : 0.55;
      out.lerp(l.id === 'throne' ? BIOME_COLORS[Biome.Volcanic] : DIRT, (1 - smooth(l.radius - 3, l.radius + 1, dl)) * dirt);
    }
  }
}

let groundCache: { pos: Float32Array; col: Float32Array; idx: Uint32Array; nrm: Float32Array } | null = null;

function buildGround() {
  if (groundCache) return groundCache;
  const n = SEG + 1;
  const pos = new Float32Array(n * n * 3);
  const col = new Float32Array(n * n * 3);
  const c = new THREE.Color();
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / SEG - 0.5) * SIZE;
      const z = (j / SEG - 0.5) * SIZE;
      const h = terrainH(x, z);
      const k = (j * n + i) * 3;
      pos[k] = x;
      pos[k + 1] = h;
      pos[k + 2] = z;
      groundColor(x, z, h, c);
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
    }
  const idx = new Uint32Array(SEG * SEG * 6);
  let p = 0;
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < SEG; i++) {
      const a = j * n + i;
      idx[p++] = a;
      idx[p++] = a + n;
      idx[p++] = a + 1;
      idx[p++] = a + 1;
      idx[p++] = a + n;
      idx[p++] = a + n + 1;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const nrm = (g.attributes.normal.array as Float32Array).slice();
  g.dispose();
  groundCache = { pos, col, idx, nrm };
  return groundCache;
}

function Ground() {
  const geo = useMemo(() => {
    const d = buildGround();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 3));
    g.setAttribute('color', new THREE.BufferAttribute(d.col, 3));
    g.setIndex(new THREE.BufferAttribute(d.idx, 1));
    g.computeBoundingSphere();
    return g;
  }, []);
  return (
    <mesh geometry={geo} receiveShadow frustumCulled={false}>
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

// ------------------------------------------------------------------ roads

function buildRoads() {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  ROADS.forEach((line, ri) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.ceil(len / 1.1);
      for (let s = 0; s < steps; s++) pts.push([ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps]);
    }
    pts.push(line[line.length - 1]);
    // round the corners a little
    for (let pass = 0; pass < 2; pass++)
      for (let i = 1; i < pts.length - 1; i++) {
        pts[i] = [(pts[i - 1][0] + pts[i][0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4];
      }
    const base = pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l;
      const nz = dx / l;
      const wob = 1.35 + vnoise(pts[i][0] * 0.3, pts[i][1] * 0.3) * 0.5;
      const biome = biomeAt(pts[i][0], pts[i][1]);
      for (let s = -1; s <= 1; s++) {
        const x = pts[i][0] + nx * wob * s;
        const z = pts[i][1] + nz * wob * s;
        pos.push(x, groundY(x, z) + 0.07 + ri * 0.006 + (s === 0 ? 0.03 : 0), z);
        if (biome === Biome.Snow) c.set('#a9a8a8');
        else if (biome === Biome.Volcanic || biome === Biome.Ash) c.set('#5a4c46');
        else c.set('#9a7c54');
        c.multiplyScalar((s === 0 ? 1.08 : 0.86) * (0.9 + vnoise(x * 0.9, z * 0.9) * 0.2));
        col.push(c.r, c.g, c.b);
      }
      if (i < pts.length - 1) {
        const k = base + i * 3;
        idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4, k + 1, k + 4, k + 2, k + 2, k + 4, k + 5);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildBridges() {
  const b = new Builder();
  for (const br of BRIDGES) {
    const ry = Math.atan2(br.dx, br.dz);
    const px = br.dz;
    const pz = -br.dx;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * 2 - 1;
      const x = br.x + br.dx * t * br.halfLen;
      const z = br.z + br.dz * t * br.halfLen;
      const y = br.y + 0.45 * (1 - t * t);
      b.box(br.halfW * 2 + 0.5, 0.5, (br.halfLen * 2) / n + 0.12, x, y - 0.3, z, '#8f8a80', ry);
      for (const s of [-1, 1]) {
        b.box(0.28, 0.75, (br.halfLen * 2) / n + 0.12, x + px * s * (br.halfW + 0.1), y + 0.3, z + pz * s * (br.halfW + 0.1), '#7b766c', ry);
      }
    }
    for (const t of [-0.42, 0.42]) {
      const x = br.x + br.dx * t * br.halfLen;
      const z = br.z + br.dz * t * br.halfLen;
      b.box(br.halfW * 2 + 0.2, 3.2, 1.1, x, br.y - 1.5, z, '#6c675f', ry);
    }
    for (const t of [-1, 1])
      for (const s of [-1, 1]) {
        const x = br.x + br.dx * t * br.halfLen + px * s * (br.halfW + 0.1);
        const z = br.z + br.dz * t * br.halfLen + pz * s * (br.halfW + 0.1);
        b.rook(x, br.y - 0.6, z, 0.38, 2.4, '#8f8a80', '#6c675f', 4);
        b.glow(x, br.y + 2.25, z, 0.3, 0.35, 0.3, '#ffb648', 0);
        addCollider(x, z, 0.5);
      }
  }
  return b;
}

// ------------------------------------------------------------------ water

const waterUniforms = {
  uTime: timeUniform,
  uColor: { value: new THREE.Color('#2f6f9a') },
  uSky: { value: new THREE.Color('#b9d6ee') },
};

const WATER_BASE = new THREE.Color('#2f6f9a');

function makeWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...waterUniforms },
    fog: true,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uSky;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        float flow = vUv.y * 5.0 - uTime * 0.55;
        float r1 = sin(flow * 6.283 + sin(vUv.x * 9.0 + uTime * 0.7) * 1.6);
        float r2 = sin(flow * 15.0 + vUv.x * 21.0 + uTime * 1.3);
        float ripple = smoothstep(0.55, 1.0, r1 * 0.6 + r2 * 0.4);
        float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        vec3 col = mix(uColor, uSky, 0.28 + ripple * 0.5);
        col = mix(uSky * 1.05, col, 0.35 + 0.65 * edge);
        gl_FragColor = vec4(col, 0.55 + 0.33 * edge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function buildRiver() {
  const pts: [number, number][] = [];
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i];
    const [bx, bz] = RIVER[i + 1];
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.6);
    for (let s = 0; s < steps; s++) pts.push([ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps]);
  }
  pts.push(RIVER[RIVER.length - 1]);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 2)];
    const b = pts[Math.min(pts.length - 1, i + 2)];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l;
    const nz = dx / l;
    if (i > 0) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const y = waterY(pts[i][0], pts[i][1]);
    const hw = 4.6;
    pos.push(pts[i][0] - nx * hw, y, pts[i][1] - nz * hw, pts[i][0] + nx * hw, y, pts[i][1] + nz * hw);
    uv.push(0, run / 30, 1, run / 30);
    if (i < pts.length - 1) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function buildLake() {
  const g = new THREE.RingGeometry(0.01, LAKE.r + 1.6, 28, 3);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  const pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i)) / (LAKE.r + 1.6);
    uv.setXY(i, 0.5 - r * 0.5, Math.atan2(pos.getZ(i), pos.getX(i)) / TAU);
  }
  g.translate(LAKE.x, waterY(LAKE.x, LAKE.z), LAKE.z);
  return g;
}

// ------------------------------------------------------------------ vegetation

/** Wheat fields: [centre x, centre z, width, depth, rotation]. */
export const FIELDS: [number, number, number, number, number][] = [
  [42, 64, 13, 9, 0.2], [20, 68, 10, 8, -0.3], [40, 48, 11, 8, 0.1], [-17, 74, 12, 9, 0.15], [18, 84, 11, 9, -0.1], [-36, 78, 12, 8, 0.4],
];

function inField(x: number, z: number, margin = 0) {
  for (const [fx, fz, fw, fd, rot] of FIELDS) {
    const dx = x - fx;
    const dz = z - fz;
    const lx = dx * Math.cos(rot) - dz * Math.sin(rot);
    const lz = dx * Math.sin(rot) + dz * Math.cos(rot);
    if (Math.abs(lx) < fw / 2 + margin && Math.abs(lz) < fd / 2 + margin) return true;
  }
  return false;
}

interface Inst {
  x: number;
  y: number;
  z: number;
  s: number;
  ry: number;
  tint: number;
}
interface Scatter {
  pine: Inst[];
  snowPine: Inst[];
  oak: Inst[];
  dead: Inst[];
  rocks: (Inst & { biome: Biome })[];
  grass: (Inst & { biome: Biome })[];
  wheat: Inst[];
}
let scatterCache: Scatter | null = null;

function clearOfPlaces(x: number, z: number, pad: number) {
  for (const l of LOCATIONS) {
    const extra = l.id === 'throne' ? 6 : l.kind === 'village' ? 1.5 : 3;
    if (Math.hypot(x - l.pos[0], z - l.pos[1]) < l.radius + extra + pad) return false;
  }
  for (const n of NPCS) if (Math.hypot(x - n.pos[0], z - n.pos[1]) < 2.5 + pad) return false;
  for (const c of CHESTS) if (Math.hypot(x - c.pos[0], z - c.pos[1]) < 2.5 + pad) return false;
  if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 1.5 + pad) return false;
  return true;
}

function buildScatter(): Scatter {
  if (scatterCache) return scatterCache;
  const rnd = mulberry(1234);
  const out: Scatter = { pine: [], snowPine: [], oak: [], dead: [], rocks: [], grass: [], wheat: [] };
  const TREE_DENSITY = [0.045, 0.085, 0.62, 0.03, 0.1, 0.3, 0.0];
  const step = 2.5;
  for (let gz = -116; gz <= 116; gz += step)
    for (let gx = -116; gx <= 116; gx += step) {
      const x = gx + (rnd() - 0.5) * step * 0.9;
      const z = gz + (rnd() - 0.5) * step * 0.9;
      const r1 = rnd();
      const r2 = rnd();
      const r3 = rnd();
      const r4 = rnd();
      if (roadDist(x, z) < 3.4 || riverDist(x, z) < 6 || !clearOfPlaces(x, z, 0) || inField(x, z, 1.5)) continue;
      const d = Math.max(Math.abs(x), Math.abs(z));
      const w = biomeWeights(x, z);
      let dens = 0;
      for (let i = 0; i < 7; i++) dens += w[i] * TREE_DENSITY[i];
      dens *= 0.55 + vnoise(x * 0.07 + 80, z * 0.07 + 20) * 0.9;
      if (d > 106) dens = Math.max(dens, 0.4) * (1 - smooth(110, 120, d));
      if (r1 > dens) continue;
      const b = biomeAt(x, z);
      const inst: Inst = { x, y: terrainH(x, z) - 0.12, z, s: 0.75 + r2 * 0.75, ry: r3 * TAU, tint: 0.82 + r4 * 0.36 };
      if (b === Biome.Snow) out.snowPine.push(inst);
      else if (b === Biome.Ash || b === Biome.Volcanic || (b === Biome.Moor && r4 < 0.6)) out.dead.push(inst);
      else if (b === Biome.Forest) (r4 < 0.72 ? out.pine : out.oak).push(inst);
      else if (b === Biome.Moor) out.pine.push(inst);
      else out.oak.push(inst);
      if (d < 106) addCollider(x, z, 0.34 * inst.s);
    }
  const ROCK_DENSITY = [0.004, 0.008, 0.012, 0.07, 0.06, 0.035, 0.16];
  for (let gz = -108; gz <= 108; gz += 3)
    for (let gx = -108; gx <= 108; gx += 3) {
      const x = gx + (rnd() - 0.5) * 2.8;
      const z = gz + (rnd() - 0.5) * 2.8;
      const r1 = rnd();
      const r2 = rnd();
      const r3 = rnd();
      if (roadDist(x, z) < 2.8 || riverDist(x, z) < 4 || !clearOfPlaces(x, z, -1) || inField(x, z, 1)) continue;
      const b = biomeAt(x, z);
      if (r1 > ROCK_DENSITY[b]) continue;
      const s = 0.4 + r2 * r2 * 1.9;
      out.rocks.push({ x, y: terrainH(x, z) - 0.1, z, s, ry: r3 * TAU, tint: 0.8 + r3 * 0.4, biome: b });
      if (s > 1.1) addCollider(x, z, s * 0.62);
    }
  const GRASS_DENSITY = [0.5, 0.6, 0.18, 0.3, 0.05, 0.03, 0];
  for (let gz = -104; gz <= 104; gz += 1.9)
    for (let gx = -104; gx <= 104; gx += 1.9) {
      const x = gx + (rnd() - 0.5) * 1.8;
      const z = gz + (rnd() - 0.5) * 1.8;
      const r1 = rnd();
      const r2 = rnd();
      if (roadDist(x, z) < 2 || riverDist(x, z) < 4.6 || !clearOfPlaces(x, z, -3.5) || inField(x, z, 0.4)) continue;
      const b = biomeAt(x, z);
      if (r1 > GRASS_DENSITY[b] * (0.4 + vnoise(x * 0.11, z * 0.11) * 1.1)) continue;
      out.grass.push({ x, y: terrainH(x, z), z, s: 0.6 + r2 * 0.7, ry: r2 * 40, tint: 0.8 + r1 * 0.5, biome: b });
    }
  for (const [fx, fz, fw, fd, rot] of FIELDS) {
    for (let lz = -fd / 2; lz <= fd / 2; lz += 0.85)
      for (let lx = -fw / 2; lx <= fw / 2; lx += 0.62) {
        const jx = lx + (rnd() - 0.5) * 0.25;
        const x = fx + jx * Math.cos(rot) + lz * Math.sin(rot);
        const z = fz - jx * Math.sin(rot) + lz * Math.cos(rot);
        const r1 = rnd();
        if (roadDist(x, z) < 2.4 || !clearOfPlaces(x, z, -2)) continue;
        out.wheat.push({ x, y: terrainH(x, z), z, s: 0.85 + r1 * 0.35, ry: rot + (r1 - 0.5) * 0.5, tint: 0.85 + r1 * 0.3 });
      }
  }
  scatterCache = out;
  return out;
}

function pineGeo(snowy: boolean) {
  const b = new Builder();
  b.cyl(0.16, 0.3, 1.8, 0, 0, 0, '#4a3524', 5);
  const g1 = snowy ? '#31503e' : '#2a5a2c';
  const g2 = snowy ? '#e9f1f7' : '#35702f';
  b.cone(1.45, 2.8, 0, 1.3, 0, g1, 6);
  b.cone(1.12, 2.6, 0, 3.0, 0, snowy ? '#7fa08e' : '#2f6630', 6);
  b.cone(0.78, 2.5, 0, 4.7, 0, g2, 5);
  return b.build();
}
function oakGeo() {
  const b = new Builder();
  b.cyl(0.2, 0.34, 2.2, 0, 0, 0, '#5a4028', 5);
  b.ball(1.5, 0, 3.3, 0, '#4d8a33', 1, 0.85, 1);
  b.ball(1.05, 0.9, 2.8, 0.4, '#3f7a2c', 1, 0.9, 1, 0);
  b.ball(0.95, -0.8, 2.9, -0.5, '#5c9a3a', 1, 0.9, 1, 0);
  b.ball(0.8, 0.1, 4.2, 0.3, '#69a843', 1, 0.8, 1, 0);
  return b.build();
}
function deadGeo() {
  const b = new Builder();
  b.cyl(0.1, 0.28, 3.4, 0, 0, 0, '#2a2220', 5, 0.05, 0.04);
  b.cyl(0.04, 0.1, 1.7, 0, 1.9, 0, '#2a2220', 4, 0.9, 0.3);
  b.cyl(0.04, 0.09, 1.5, 0, 2.5, 0, '#241d1c', 4, -0.8, -0.6);
  b.cyl(0.03, 0.07, 1.2, 0, 3.0, 0, '#241d1c', 4, 0.3, 1.0);
  return b.build();
}
function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.75 + vnoise(p.getX(i) * 3 + 5, p.getZ(i) * 3 + p.getY(i) * 2) * 0.5;
    p.setXYZ(i, p.getX(i) * k, Math.max(-0.3, p.getY(i) * k * 0.75), p.getZ(i) * k);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
  return g;
}
function grassGeo() {
  const b = new Builder();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.3;
    b.add(new THREE.ConeGeometry(0.07, 0.42 + (i % 2) * 0.16, 3, 1, true), '#ffffff', Math.sin(a) * 0.12, 0.2, Math.cos(a) * 0.12, Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
  }
  return b.build();
}
function wheatGeo() {
  const b = new Builder();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    b.add(new THREE.ConeGeometry(0.05, 0.95, 3, 1, true), '#c9a43c', Math.sin(a) * 0.14, 0.47, Math.cos(a) * 0.14, Math.cos(a) * 0.14, 0, -Math.sin(a) * 0.14);
    b.add(new THREE.ConeGeometry(0.075, 0.34, 3, 1, false), '#f0cf5a', Math.sin(a) * 0.27, 1.02, Math.cos(a) * 0.27, Math.PI, 0, 0);
  }
  return b.build();
}

const _mat = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _col = new THREE.Color();

function Instances({ geo, list, cast = false, tint, lean = 0, sway = false, duck = false }: {
  geo: THREE.BufferGeometry;
  list: Inst[];
  cast?: boolean;
  tint?: (i: Inst, c: THREE.Color) => void;
  lean?: number;
  sway?: boolean;
  duck?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const mat = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    if (sway) {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = waterUniforms.uTime;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             #ifdef USE_INSTANCING
               float ph = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.27;
               transformed.x += sin(uTime * 1.7 + ph) * 0.16 * transformed.y;
               transformed.z += cos(uTime * 1.3 + ph * 1.3) * 0.09 * transformed.y;
             #endif`,
          );
      };
    }
    if (duck) {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uSegA = duckUniforms.uSegA;
        sh.uniforms.uSegB = duckUniforms.uSegB;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform vec2 uSegA;\nuniform vec2 uSegB;')
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             #ifdef USE_INSTANCING
               vec2 io = instanceMatrix[3].xz;
               vec2 ab = uSegB - uSegA;
               float tt = clamp(dot(io - uSegA, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
               float dd = distance(io, uSegA + ab * tt);
               transformed *= mix(0.14, 1.0, smoothstep(1.8, 4.4, dd));
             #endif`,
          );
      };
    }
    return m;
  }, [sway, duck]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    list.forEach((t, i) => {
      _e.set(Math.sin(t.ry * 7) * lean, t.ry, Math.cos(t.ry * 5) * lean);
      _mat.compose(_v.set(t.x, t.y, t.z), _q.setFromEuler(_e), _s.set(t.s, t.s * (0.9 + (t.tint - 0.8) * 0.5), t.s));
      m.setMatrixAt(i, _mat);
      if (tint) tint(t, _col);
      else _col.setScalar(t.tint);
      m.setColorAt(i, _col);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [list, tint, lean]);
  if (list.length === 0) return null;
  return <instancedMesh ref={ref} args={[geo, mat, list.length]} castShadow={cast} receiveShadow={false} frustumCulled={false} />;
}

const GRASS_TINT = ['#a9b84a', '#6fa040', '#3d6a2c', '#8a8a5c', '#5c5040', '#c9d6dc', '#333333'].map((h) => new THREE.Color(h));
const ROCK_TINT = ['#8d8a82', '#84847c', '#5c6456', '#77746e', '#3c3432', '#c2ccd6', '#221e26'].map((h) => new THREE.Color(h));
const grassTint = (i: Inst, c: THREE.Color) => c.copy(GRASS_TINT[(i as Inst & { biome: Biome }).biome]).multiplyScalar(i.tint);
const rockTint = (i: Inst, c: THREE.Color) => c.copy(ROCK_TINT[(i as Inst & { biome: Biome }).biome]).multiplyScalar(i.tint);

/** Lantern glows on the bridge posts; rendered together with the landmark glows. */
export const bridgeGlows: Glow[] = [];

export function Terrain() {
  const data = useMemo(() => {
    clearColliders();
    scatterCache = null;
    const scatter = buildScatter();
    const bridges = buildBridges();
    bridgeGlows.length = 0;
    bridgeGlows.push(...bridges.glows);
    return {
      scatter,
      roads: buildRoads(),
      bridgeGeo: bridges.build(),
      river: buildRiver(),
      lake: buildLake(),
      water: makeWaterMaterial(),
      pine: pineGeo(false),
      snowPine: pineGeo(true),
      oak: oakGeo(),
      dead: deadGeo(),
      rock: rockGeo(),
      grass: grassGeo(),
      wheat: wheatGeo(),
    };
  }, []);
  useFrame((_, dt) => {
    waterUniforms.uTime.value += Math.min(dt, 0.1);
    waterUniforms.uSky.value.copy(tod.skyHorizon).lerp(tod.skyTop, 0.4);
    waterUniforms.uColor.value.copy(WATER_BASE).multiplyScalar(clamp(1 - tod.night * 0.72, 0.2, 1));
  });

  return (
    <group>
      <Ground />
      <mesh geometry={data.roads} receiveShadow>
        <meshLambertMaterial vertexColors polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <mesh geometry={data.bridgeGeo} castShadow receiveShadow>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={data.river} material={data.water} renderOrder={2} frustumCulled={false} />
      <mesh geometry={data.lake} material={data.water} renderOrder={2} />
      <Instances geo={data.pine} list={data.scatter.pine} cast duck lean={0.05} />
      <Instances geo={data.snowPine} list={data.scatter.snowPine} cast duck lean={0.05} />
      <Instances geo={data.oak} list={data.scatter.oak} cast duck lean={0.04} />
      <Instances geo={data.dead} list={data.scatter.dead} cast duck lean={0.12} />
      <Instances geo={data.rock} list={data.scatter.rocks} tint={rockTint} lean={0.5} />
      <Instances geo={data.grass} list={data.scatter.grass} tint={grassTint} sway />
      <Instances geo={data.wheat} list={data.scatter.wheat} sway />
    </group>
  );
}

/** Keep the hero's biome up to date for barks and dust. */
export function sampleHeroBiome() {
  W.hero.biome = biomeAt(W.hero.x, W.hero.z);
}
