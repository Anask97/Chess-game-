import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LOCATIONS } from '../campaign/worldData';
import type { LocationStatus } from '../campaign/types';
import { useCampaign } from '../campaign/store';
import { LAKE, TAU, W, addCollider, addCutaway, injectCutaway, groundY, statusOf, timeUniform, tod, waterY } from './core';
import { Builder, LANDMARK_SCALE, MILL_HUB, buildLandmark, type Glow, type Landmark } from './build';
import { bridgeGlows } from './Terrain';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

interface Placed {
  id: string;
  x: number;
  y: number;
  z: number;
  lm: Landmark;
}

export function makeFlagMaterial(color: string, cutaway = false) {
  const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.22 });
  m.onBeforeCompile = (sh) => {
    if (cutaway) injectCutaway(sh);
    sh.uniforms.uTime = timeUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float fph = 0.0;
         #ifdef USE_INSTANCING
           fph = instanceMatrix[3][0] + instanceMatrix[3][2];
         #endif
         float fw = transformed.x;
         transformed.z += sin(fw * 4.2 - uTime * 6.0 + fph) * 0.16 * fw;
         transformed.y += sin(fw * 3.0 - uTime * 4.0 + fph) * 0.05 * fw - fw * fw * 0.05;`,
      );
  };
  return m;
}

/** Swallow-tailed banner, hoisted at x = 0 and flying along +x. */
export function makeFlagGeometry() {
  const g = new THREE.PlaneGeometry(1.5, 0.95, 8, 2);
  g.translate(0.75, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    if (x > 1.2 && Math.abs(p.getY(i)) < 0.1) p.setX(i, 1.05);
  }
  return g;
}

function buildBoats() {
  const b = new Builder();
  const wy = waterY(LAKE.x, LAKE.z);
  const boats: [number, number, number][] = [[LAKE.x - 1.4, LAKE.z + 1.2, 0.6], [LAKE.x + 1.8, LAKE.z - 2.2, 2.2], [LAKE.x + 0.6, LAKE.z + 3.0, -0.9]];
  for (const [x, z, ry] of boats) {
    b.box(0.9, 0.35, 2.4, x, wy + 0.1, z, '#6b4a2e', ry);
    b.cone(0.45, 0.9, x + Math.sin(ry) * 1.6, wy + 0.1, z + Math.cos(ry) * 1.6, '#6b4a2e', 4, Math.PI / 2, 0, ry);
    b.cyl(0.04, 0.05, 2.2, x, wy + 0.2, z, '#47311f', 4);
    b.box(0.04, 1.4, 1.1, x, wy + 1.5, z + 0.05, '#d8d0bc', ry + 0.3);
  }
  // jetty from the village towards the water
  const jx = LAKE.x + LAKE.r + 2.6;
  const jz = LAKE.z + 0.6;
  for (let i = 0; i < 6; i++) {
    b.box(1.0, 0.12, 1.3, jx - i * 0.95, wy + 0.55, jz, i % 2 ? '#7a5a3a' : '#6b4a2e', 0.05);
    if (i % 2 === 0) {
      b.cyl(0.07, 0.07, 1.6, jx - i * 0.95, wy - 0.9, jz - 0.6, '#47311f', 4);
      b.cyl(0.07, 0.07, 1.6, jx - i * 0.95, wy - 0.9, jz + 0.6, '#47311f', 4);
    }
  }
  return b.build();
}

function buildSails() {
  const b = new Builder();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    b.box(0.12, 3.6, 0.08, Math.sin(a) * 1.8, Math.cos(a) * 1.8, 0, '#5a4028', 0, 0, -a);
    b.box(0.9, 2.6, 0.04, Math.sin(a) * 2.1 + Math.cos(a) * 0.45, Math.cos(a) * 2.1 - Math.sin(a) * 0.45, 0.02, '#e8e0cc', 0, 0, -a);
  }
  b.cyl(0.2, 0.2, 0.5, 0, 0, -0.25, '#47311f', 6, Math.PI / 2);
  return b.build();
}

const PUFFS = 5;

export function Landmarks() {
  const locations = useCampaign((s) => s.locations);
  const placed = useMemo<Placed[]>(
    () =>
      LOCATIONS.map((l) => {
        const lm = buildLandmark(l.id);
        const x = l.pos[0];
        const z = l.pos[1];
        for (const c of lm.colliders) addCollider(x + c.x, z + c.z, c.r);
        return { id: l.id, x, z, y: groundY(x, z) - 0.12, lm };
      }),
    [],
  );
  const status = useMemo(() => {
    const out: Record<string, LocationStatus> = {};
    for (const l of LOCATIONS) out[l.id] = statusOf(locations, l);
    return out;
  }, [locations]);

  const material = useMemo(() => addCutaway(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })), []);
  const plainMaterial = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), []);
  const flagGeo = useMemo(makeFlagGeometry, []);
  const goldMat = useMemo(() => makeFlagMaterial('#f2bb3c', true), []);
  const redMat = useMemo(() => makeFlagMaterial('#b3161a', true), []);
  const boats = useMemo(buildBoats, []);
  const sails = useMemo(buildSails, []);

  // ---- glows
  const glows = useMemo(() => {
    const night: (Glow & { wx: number; wy: number; wz: number })[] = [];
    const always: (Glow & { wx: number; wy: number; wz: number })[] = [];
    for (const p of placed) for (const g of p.lm.glows) (g.always ? always : night).push({ ...g, wx: p.x + g.x, wy: p.y + g.y, wz: p.z + g.z });
    for (const g of bridgeGlows) night.push({ ...g, wx: g.x, wy: g.y, wz: g.z });
    return { night, always };
  }, [placed]);
  const nightRef = useRef<THREE.InstancedMesh>(null);
  const alwaysRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    for (const [ref, list] of [[nightRef, glows.night], [alwaysRef, glows.always]] as const) {
      const m = ref.current;
      if (!m) continue;
      list.forEach((g, i) => {
        _m.compose(_v.set(g.wx, g.wy, g.wz), _q.setFromAxisAngle(UP, g.ry), _s.set(g.sx, g.sy, g.sz));
        m.setMatrixAt(i, _m);
        m.setColorAt(i, _c.set(g.color));
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }, [glows]);

  // ---- banners, recoloured when a stronghold falls
  const flagLists = useMemo(() => {
    const gold: number[][] = [];
    const red: number[][] = [];
    for (const p of placed) {
      const loc = LOCATIONS.find((l) => l.id === p.id)!;
      const isGold = loc.kind !== 'stronghold' || status[p.id] === 'conquered';
      for (const f of p.lm.flags) (isGold ? gold : red).push([p.x + f.x, p.y + f.y, p.z + f.z, f.ry, f.s]);
    }
    return { gold, red };
  }, [placed, status]);
  const goldRef = useRef<THREE.InstancedMesh>(null);
  const redRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    for (const [ref, list] of [[goldRef, flagLists.gold], [redRef, flagLists.red]] as const) {
      const m = ref.current;
      if (!m) continue;
      for (let i = 0; i < 80; i++) {
        const f = list[i];
        if (f) _m.compose(_v.set(f[0], f[1], f[2]), _q.setFromAxisAngle(UP, f[3] - Math.PI / 2), _s.set(f[4], f[4], f[4]));
        else _m.makeScale(0, 0, 0);
        m.setMatrixAt(i, _m);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }, [flagLists]);

  // ---- smoke (stops when a stronghold is conquered) and the shroud over locked strongholds
  const smokeSources = useMemo(() => {
    const out: number[][] = [];
    for (const p of placed) {
      if (status[p.id] === 'conquered') continue;
      for (const s of p.lm.smokes) out.push([p.x + s.x, p.y + s.y, p.z + s.z, s.s]);
    }
    return out;
  }, [placed, status]);
  const mistSources = useMemo(() => {
    const out: number[][] = [];
    for (const p of placed) {
      const loc = LOCATIONS.find((l) => l.id === p.id)!;
      if (loc.kind === 'stronghold' && status[p.id] === 'locked') out.push([p.x, p.y, p.z, loc.radius]);
    }
    return out;
  }, [placed, status]);
  const smokeRef = useRef<THREE.InstancedMesh>(null);
  const mistRef = useRef<THREE.InstancedMesh>(null);
  const sailRef = useRef<THREE.Mesh>(null);
  const boatRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const beacons = useRef<(THREE.Group | null)[]>([]);
  const strongholds = useMemo(() => placed.filter((p) => LOCATIONS.find((l) => l.id === p.id)!.kind === 'stronghold'), [placed]);
  const mill = placed.find((p) => p.id === 'millbrook')!;
  const shrine = placed.find((p) => p.id === 'shrine')!;

  useFrame(() => {
    const t = W.clock;
    if (nightRef.current) (nightRef.current.material as THREE.MeshBasicMaterial).color.setScalar(0.3 + tod.night * 1.3);
    if (alwaysRef.current) (alwaysRef.current.material as THREE.MeshBasicMaterial).color.setScalar(1.0 + tod.night * 0.5 + Math.sin(t * 3) * 0.08);
    const sm = smokeRef.current;
    if (sm) {
      let k = 0;
      for (let i = 0; i < smokeSources.length; i++) {
        const s = smokeSources[i];
        for (let j = 0; j < PUFFS; j++) {
          const life = (t * 0.14 + j / PUFFS + i * 0.37) % 1;
          const sc = s[3] * (0.5 + life * 2.2) * Math.min(1, (1 - life) * 3.5) * Math.min(1, life * 8);
          _m.compose(_v.set(s[0] + life * life * 7 * s[3] + Math.sin(i + j * 2.1 + t * 0.5) * 0.4, s[1] + life * 9 * s[3], s[2] + life * 2 * s[3]), _q.identity(), _s.set(sc, sc * 0.9, sc));
          sm.setMatrixAt(k++, _m);
        }
      }
      sm.count = k;
      sm.instanceMatrix.needsUpdate = true;
    }
    const mi = mistRef.current;
    if (mi) {
      let k = 0;
      for (let i = 0; i < mistSources.length; i++) {
        const s = mistSources[i];
        for (let j = 0; j < 9; j++) {
          const a = (j / 9) * TAU + t * 0.07 * (j % 2 ? 1 : -1) + i;
          const r = s[3] * (0.75 + (j % 3) * 0.22);
          const sc = s[3] * (0.34 + (j % 4) * 0.07) * (1 + Math.sin(t * 0.5 + j) * 0.08);
          _m.compose(_v.set(s[0] + Math.sin(a) * r, s[1] + 0.8 + (j % 3) * 1.5 + Math.sin(t * 0.4 + j * 2) * 0.4, s[2] + Math.cos(a) * r), _q.identity(), _s.set(sc * 1.5, sc * 0.4, sc * 1.5));
          mi.setMatrixAt(k++, _m);
        }
      }
      mi.count = k;
      mi.instanceMatrix.needsUpdate = true;
    }
    if (sailRef.current) sailRef.current.rotation.z = t * 0.7;
    if (boatRef.current) {
      boatRef.current.position.y = Math.sin(t * 1.3) * 0.06;
      boatRef.current.rotation.z = Math.sin(t * 0.9) * 0.012;
    }
    if (beamRef.current) (beamRef.current.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(t * 1.6) * 0.06 + tod.night * 0.15;
    for (let i = 0; i < strongholds.length; i++) {
      const g = beacons.current[i];
      if (!g) continue;
      const on = status[strongholds[i].id] === 'available';
      g.visible = on;
      if (!on) continue;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + i);
      const beam = g.children[0] as THREE.Mesh;
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.22 + pulse * 0.2 + tod.night * 0.12;
      const ring = g.children[1] as THREE.Mesh;
      const rs = 1 + ((t * 0.5 + i * 0.3) % 1) * 1.6;
      ring.scale.set(rs, rs, rs);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - ((t * 0.5 + i * 0.3) % 1));
    }
  });

  return (
    <group>
      {placed.map((p) => (
        <mesh key={p.id} geometry={p.lm.geo} material={material} position={[p.x, p.y, p.z]} castShadow receiveShadow />
      ))}
      <instancedMesh ref={nightRef} args={[undefined, undefined, Math.max(1, glows.night.length)]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={alwaysRef} args={[undefined, undefined, Math.max(1, glows.always.length)]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={goldRef} args={[flagGeo, goldMat, 80]} frustumCulled={false} />
      <instancedMesh ref={redRef} args={[flagGeo, redMat, 80]} frustumCulled={false} />
      <instancedMesh ref={smokeRef} args={[undefined, undefined, 40 * PUFFS]} frustumCulled={false} renderOrder={3}>
        <icosahedronGeometry args={[1, 1]} />
        <meshLambertMaterial color="#4a4448" transparent opacity={0.5} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={mistRef} args={[undefined, undefined, 6 * 9]} frustumCulled={false} renderOrder={4}>
        <icosahedronGeometry args={[1, 2]} />
        <meshBasicMaterial color="#1a1226" transparent opacity={0.3} depthWrite={false} />
      </instancedMesh>
      <mesh ref={sailRef} geometry={sails} material={plainMaterial} position={[mill.x + MILL_HUB[0] * LANDMARK_SCALE.millbrook[0], mill.y + MILL_HUB[1] * LANDMARK_SCALE.millbrook[1], mill.z + MILL_HUB[2] * LANDMARK_SCALE.millbrook[0] + 0.15]} scale={1.3} castShadow />
      <mesh ref={boatRef} geometry={boats} material={plainMaterial} castShadow />
      <mesh ref={beamRef} position={[shrine.x, shrine.y + 22, shrine.z]}>
        <cylinderGeometry args={[0.5, 1.5, 44, 12, 1, true]} />
        <meshBasicMaterial color="#fff0b0" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} fog={false} />
      </mesh>
      {strongholds.map((p, i) => (
        <group key={p.id} ref={(g) => { beacons.current[i] = g; }} position={[p.x, p.y, p.z]} visible={false}>
          <mesh position={[0, 45, 0]}>
            <cylinderGeometry args={[0.7, 1.2, 90, 10, 1, true]} />
            <meshBasicMaterial color="#ffd66b" transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} fog={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.4, 0]}>
            <ringGeometry args={[4.4, 5.0, 40]} />
            <meshBasicMaterial color="#ffd66b" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
