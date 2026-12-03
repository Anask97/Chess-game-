import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGame } from '../store/gameStore';
import type { FxEvent, Side } from '../game/types';
import { squareWorld } from '../game/rules';
import { runeCircle, softDot } from './textures';
import { SIDE_COLORS } from './materials';
import { sdt } from './cinema';

// ---------------------------------------------------------------------------
// Generic CPU particle burst
// ---------------------------------------------------------------------------

interface BurstOpts {
  count: number;
  origin: [number, number, number];
  colors: string[];
  size: [number, number];
  life: [number, number];
  speed: [number, number];
  /** spawn spread radius */
  spread?: number;
  /** initial height spread */
  height?: number;
  dir?: 'sphere' | 'up' | 'ring' | 'down' | 'swirl';
  gravity?: number;
  drag?: number;
  delay?: number;
  additive?: boolean;
  /** continuous emission duration (seconds); 0 = single burst */
  emit?: number;
  /** overall opacity multiplier */
  alpha?: number;
}

const pointsVS = `
  attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
  varying float vAlpha; varying vec3 vColor; uniform float uScale;
  void main(){
    vAlpha = aAlpha; vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const pointsFS = `
  uniform sampler2D uTex; varying float vAlpha; varying vec3 vColor;
  void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha); }`;

function Burst(o: BurstOpts) {
  const ref = useRef<THREE.Points>(null);
  const n = o.count;
  const sim = useMemo(() => {
    const pos = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    const life = new Float32Array(n);
    const max = new Float32Array(n);
    const size = new Float32Array(n);
    const baseSize = new Float32Array(n);
    const alpha = new Float32Array(n);
    const color = new Float32Array(n * 3);
    const born = new Float32Array(n);
    const cols = o.colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      born[i] = (o.delay ?? 0) + (o.emit ? (i / n) * o.emit : 0);
      const c = cols[i % cols.length];
      color.set([c.r, c.g, c.b], i * 3);
      max[i] = o.life[0] + Math.random() * (o.life[1] - o.life[0]);
      baseSize[i] = o.size[0] + Math.random() * (o.size[1] - o.size[0]);
      life[i] = -1;
    }
    return { pos, vel, life, max, size, baseSize, alpha, color, born };
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  const t = useRef(0);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTex: { value: softDot() }, uScale: { value: 300 } },
        vertexShader: pointsVS,
        fragmentShader: pointsFS,
        transparent: true,
        depthWrite: false,
        blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => () => mat.dispose(), [mat]);

  const spawn = (i: number) => {
    const s = o.spread ?? 0.1;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * s;
    sim.pos[i * 3] = o.origin[0] + Math.cos(a) * r;
    sim.pos[i * 3 + 1] = o.origin[1] + Math.random() * (o.height ?? 0);
    sim.pos[i * 3 + 2] = o.origin[2] + Math.sin(a) * r;
    const sp = o.speed[0] + Math.random() * (o.speed[1] - o.speed[0]);
    let vx = 0,
      vy = 0,
      vz = 0;
    switch (o.dir ?? 'sphere') {
      case 'sphere': {
        const u = Math.random() * 2 - 1;
        const th = Math.random() * Math.PI * 2;
        const k = Math.sqrt(1 - u * u);
        vx = k * Math.cos(th);
        vy = Math.abs(u) * 0.8 + 0.3;
        vz = k * Math.sin(th);
        break;
      }
      case 'up':
        vx = (Math.random() - 0.5) * 0.3;
        vy = 1;
        vz = (Math.random() - 0.5) * 0.3;
        break;
      case 'down':
        vx = (Math.random() - 0.5) * 0.2;
        vy = -1;
        vz = (Math.random() - 0.5) * 0.2;
        break;
      case 'ring':
        vx = Math.cos(a);
        vy = 0.1 + Math.random() * 0.2;
        vz = Math.sin(a);
        break;
      case 'swirl':
        vx = -Math.sin(a) * 0.8;
        vy = 0.6;
        vz = Math.cos(a) * 0.8;
        break;
    }
    sim.vel[i * 3] = vx * sp;
    sim.vel[i * 3 + 1] = vy * sp;
    sim.vel[i * 3 + 2] = vz * sp;
    sim.life[i] = 0;
  };

  useFrame((state, delta) => {
    const dt = sdt(delta);
    t.current += dt;
    mat.uniforms.uScale.value = state.size.height * 0.55 * state.viewport.dpr;
    const g = o.gravity ?? 0;
    const drag = o.drag ?? 0.6;
    for (let i = 0; i < n; i++) {
      if (sim.life[i] < 0) {
        if (t.current >= sim.born[i]) spawn(i);
        else {
          sim.alpha[i] = 0;
          continue;
        }
      }
      if (sim.life[i] > sim.max[i]) {
        sim.alpha[i] = 0;
        continue;
      }
      sim.life[i] += dt;
      sim.vel[i * 3 + 1] -= g * dt;
      const k = Math.max(0, 1 - drag * dt);
      sim.vel[i * 3] *= k;
      sim.vel[i * 3 + 1] *= k;
      sim.vel[i * 3 + 2] *= k;
      sim.pos[i * 3] += sim.vel[i * 3] * dt;
      sim.pos[i * 3 + 1] += sim.vel[i * 3 + 1] * dt;
      sim.pos[i * 3 + 2] += sim.vel[i * 3 + 2] * dt;
      if (sim.pos[i * 3 + 1] < 0.02 && g > 0) {
        sim.pos[i * 3 + 1] = 0.02;
        sim.vel[i * 3 + 1] *= -0.3;
      }
      const l = sim.life[i] / sim.max[i];
      sim.alpha[i] = (l < 0.1 ? l / 0.1 : 1 - (l - 0.1) / 0.9) * (o.alpha ?? 1);
      sim.size[i] = sim.baseSize[i] * (0.6 + 0.6 * (1 - l));
    }
    const geo = ref.current?.geometry;
    if (geo) {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
    }
  });

  return (
    <points ref={ref} material={mat} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[sim.pos, 3]} />
        <bufferAttribute attach="attributes-aSize" args={[sim.size, 1]} />
        <bufferAttribute attach="attributes-aAlpha" args={[sim.alpha, 1]} />
        <bufferAttribute attach="attributes-aColor" args={[sim.color, 3]} />
      </bufferGeometry>
    </points>
  );
}

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

function useClock() {
  const t = useRef(0);
  useFrame((_, d) => {
    t.current += sdt(d);
  });
  return t;
}

/** Expanding ring on the ground. */
function Shockwave({ pos, color, maxR = 2.2, dur = 0.8, delay = 0, y = 0.03 }: { pos: [number, number]; color: string; maxR?: number; dur?: number; delay?: number; y?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const t = useClock();
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const k = Math.max(0, (t.current - delay) / dur);
    m.visible = k > 0 && k < 1;
    const s = 0.2 + k * maxR;
    m.scale.set(s, s, s);
    (m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
  });
  return (
    <mesh ref={ref} position={[pos[0], y, pos[1]]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
      <ringGeometry args={[0.8, 1, 48]} />
      <meshBasicMaterial color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

// A fixed pool of point lights is shared by all effects. Mounting/unmounting
// lights would change the light count and force shader recompiles (stutter).
interface LightReq {
  pos: THREE.Vector3;
  color: THREE.Color;
  intensity: number;
}
const lightReqs = new Set<LightReq>();

function useLightReq(color: string) {
  const req = useMemo<LightReq>(() => ({ pos: new THREE.Vector3(), color: new THREE.Color(color), intensity: 0 }), [color]);
  useEffect(() => {
    lightReqs.add(req);
    return () => {
      lightReqs.delete(req);
    };
  }, [req]);
  return req;
}

function FlashLight({ pos, color, intensity = 30, dur = 0.7, delay = 0, y = 1 }: { pos: [number, number]; color: string; intensity?: number; dur?: number; delay?: number; y?: number }) {
  const req = useLightReq(color);
  const t = useClock();
  useFrame(() => {
    const k = (t.current - delay) / dur;
    req.pos.set(pos[0], y, pos[1]);
    req.intensity = k < 0 || k > 1 ? 0 : intensity * (1 - k) * (1 - k);
  });
  return null;
}

const POOL = 3;
function FxLights() {
  const refs = useRef<(THREE.PointLight | null)[]>([]);
  useFrame(() => {
    const active = [...lightReqs].filter((r) => r.intensity > 0.01).sort((a, b) => b.intensity - a.intensity);
    for (let i = 0; i < POOL; i++) {
      const l = refs.current[i];
      if (!l) continue;
      const r = active[i];
      if (r) {
        l.position.copy(r.pos);
        l.color.copy(r.color);
        l.intensity = r.intensity;
      } else l.intensity = 0;
    }
  });
  return (
    <>
      {Array.from({ length: POOL }).map((_, i) => (
        <pointLight key={i} ref={(el) => void (refs.current[i] = el)} intensity={0} distance={10} decay={1.5} />
      ))}
    </>
  );
}

/** Glowing rune circle on the ground. */
function RuneCircle({ pos, color, size = 1.6, dur = 2, spin = 1 }: { pos: [number, number]; color: string; size?: number; dur?: number; spin?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const t = useClock();
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const k = t.current / dur;
    const appear = Math.min(1, k * 5);
    const fade = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    m.scale.setScalar(size * (0.4 + 0.6 * appear));
    m.rotation.z = t.current * spin;
    (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, appear * fade);
  });
  return (
    <mesh ref={ref} position={[pos[0], 0.02, pos[1]]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={runeCircle()} color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

/** Column of light. */
function Pillar({ pos, color, height = 6, radius = 0.45, dur = 1.6, delay = 0 }: { pos: [number, number]; color: string; height?: number; radius?: number; dur?: number; delay?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const t = useClock();
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const k = (t.current - delay) / dur;
    m.visible = k > 0 && k < 1;
    const w = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
    m.scale.set(Math.max(0.01, w), 1, Math.max(0.01, w));
    (m.material as THREE.MeshBasicMaterial).opacity = w * 0.55;
  });
  return (
    <mesh ref={ref} position={[pos[0], height / 2, pos[1]]} visible={false}>
      <cylinderGeometry args={[radius, radius * 1.15, height, 24, 1, true]} />
      <meshBasicMaterial color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** Physical fragments of a shattered piece. */
function Fragments({ pos, side, height, fire }: { pos: [number, number]; side: Side; height: number; fire?: boolean }) {
  const N = 46;
  const ref = useRef<THREE.InstancedMesh>(null);
  const sim = useMemo(() => {
    const p = [] as { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; vr: number; s: number }[];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.25;
      const sp = 1.5 + Math.random() * 3.5;
      p.push({
        x: pos[0] + Math.cos(a) * r,
        y: Math.random() * height,
        z: pos[1] + Math.sin(a) * r,
        vx: Math.cos(a) * sp,
        vy: 2 + Math.random() * 4.5,
        vz: Math.sin(a) * sp,
        rx: Math.random() * 6,
        ry: Math.random() * 6,
        vr: (Math.random() - 0.5) * 18,
        s: 0.05 + Math.random() * 0.1,
      });
    }
    return p;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const mat = useMemo(
    () =>
      side === 'w'
        ? new THREE.MeshStandardMaterial({ color: '#e8b65c', metalness: 1, roughness: 0.3, emissive: fire ? '#ff5a10' : '#4a2a00', emissiveIntensity: fire ? 1.2 : 0.4 })
        : new THREE.MeshStandardMaterial({ color: '#3a3a44', metalness: 0.9, roughness: 0.4, emissive: fire ? '#ff5a10' : '#5a0000', emissiveIntensity: fire ? 1.2 : 0.6 }),
    [side, fire],
  );
  const t = useClock();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, delta) => {
    const dt = sdt(delta);
    const m = ref.current;
    if (!m) return;
    const fade = Math.max(0, 1 - Math.max(0, t.current - 2.2) / 0.8);
    for (let i = 0; i < N; i++) {
      const f = sim[i];
      f.vy -= 9.8 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      if (f.y < f.s * 0.5) {
        f.y = f.s * 0.5;
        f.vy *= -0.35;
        f.vx *= 0.6;
        f.vz *= 0.6;
        f.vr *= 0.6;
      }
      f.rx += f.vr * dt;
      f.ry += f.vr * 0.7 * dt;
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(f.rx, f.ry, 0);
      dummy.scale.setScalar(f.s * fade);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} material={mat} castShadow frustumCulled={false}>
      <tetrahedronGeometry args={[1, 0]} />
    </instancedMesh>
  );
}

function Fireball({ to, dur = 0.9 }: { to: [number, number]; dur?: number }) {
  const ref = useRef<THREE.Group>(null);
  const req = useLightReq('#ff7a2a');
  const t = useClock();
  const start = useMemo(() => new THREE.Vector3(to[0] + 3, 11, to[1] - 4), [to]);
  const end = useMemo(() => new THREE.Vector3(to[0], 0.3, to[1]), [to]);
  useFrame(() => {
    if (!ref.current) return;
    const k = Math.min(1, t.current / dur);
    ref.current.visible = k < 1;
    ref.current.position.lerpVectors(start, end, k * k);
    ref.current.scale.setScalar(0.6 + k * 0.6);
    req.pos.copy(ref.current.position);
    req.intensity = k < 1 ? 30 : 0;
  });
  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.35, 16, 12]} />
        <meshBasicMaterial color="#fff0b0" toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.6, 16, 12]} />
        <meshBasicMaterial color="#ff6a1a" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Effect compositions
// ---------------------------------------------------------------------------

const HEIGHT: Record<string, number> = { p: 0.8, n: 1.05, b: 1.15, r: 0.95, q: 1.3, k: 1.5 };

function Effect({ fx }: { fx: FxEvent }) {
  const DUR: Record<string, number> = {
    shatter: 3.2,
    firestorm: 3.2,
    freezeWave: 2.8,
    summon: 2.6,
    ambush: 1.8,
    portal: 2.2,
    fortify: 1.8,
    divine: 2.6,
    ransom: 2.6,
    rally: 1.6,
    vanish: 1.8,
    dust: 1,
  };
  const t = useRef(0);
  useFrame((_, d) => {
    t.current += sdt(d);
    if (t.current > (DUR[fx.kind] ?? 2)) useGame.getState().removeFx(fx.id);
  });

  const at = (sq?: string): [number, number] => (sq ? squareWorld(sq as never) : [0, 0]);
  const p = at(fx.square);
  const col = SIDE_COLORS[fx.color ?? 'w'];

  switch (fx.kind) {
    case 'shatter': {
      const h = HEIGHT[fx.pieceType ?? 'p'];
      const sparks = fx.fire ? ['#ffb347', '#ff5a1f', '#ffe08a'] : [col.spark, col.spark2, '#ffffff'];
      return (
        <group>
          <Fragments pos={p} side={fx.color ?? 'w'} height={h} fire={fx.fire} />
          <Burst count={140} origin={[p[0], h * 0.5, p[1]]} colors={sparks} size={[0.08, 0.22]} life={[0.4, 1.3]} speed={[2, 7]} gravity={6} drag={1.2} spread={0.2} height={h * 0.5} />
          <Burst count={26} origin={[p[0], 0.2, p[1]]} colors={['#8a7a70', '#6a5e56']} size={[0.8, 1.6]} life={[1.2, 2.2]} speed={[0.4, 1.2]} dir="ring" drag={1.5} spread={0.3} additive={false} alpha={0.35} />
          <Shockwave pos={p} color={fx.fire ? '#ff7a2a' : col.spark} maxR={2.6} dur={0.7} />
          <Shockwave pos={p} color="#ffffff" maxR={1.4} dur={0.45} />
          <FlashLight pos={p} color={fx.fire ? '#ff7a2a' : col.spark} intensity={40} dur={0.8} />
        </group>
      );
    }
    case 'firestorm':
      return (
        <group>
          <Fireball to={p} />
          <Burst count={160} origin={[p[0], 0.1, p[1]]} colors={['#ff4a10', '#ff9a2a', '#ffe08a', '#ff2a00']} size={[0.25, 0.7]} life={[0.6, 1.6]} speed={[1.5, 4]} dir="up" drag={1} spread={0.5} delay={0.9} emit={0.8} />
          <Burst count={80} origin={[p[0], 0.4, p[1]]} colors={['#ffd27a', '#ff5a1f']} size={[0.08, 0.2]} life={[0.5, 1.2]} speed={[3, 8]} gravity={7} drag={0.8} delay={0.9} />
          <Burst count={24} origin={[p[0], 0.5, p[1]]} colors={['#7a6a60', '#5a4e48']} size={[0.9, 1.7]} life={[1.4, 2.4]} speed={[0.5, 1.2]} dir="up" drag={0.8} spread={0.4} delay={1.1} additive={false} alpha={0.3} />
          <Shockwave pos={p} color="#ff6a1a" maxR={3.2} dur={0.8} delay={0.9} />
          <FlashLight pos={p} color="#ff6a1a" intensity={60} dur={1.4} delay={0.9} />
        </group>
      );
    case 'freezeWave': {
      const z = fx.side === 'b' ? -2 : 2;
      return (
        <group>
          <Shockwave pos={[0, z]} color="#9fe3ff" maxR={6} dur={1.3} />
          <Shockwave pos={[0, z]} color="#ffffff" maxR={4} dur={1} delay={0.2} />
          <Burst count={220} origin={[0, 5, z]} colors={['#e6f8ff', '#9fdcff', '#ffffff']} size={[0.06, 0.16]} life={[1.6, 2.6]} speed={[0.6, 1.5]} dir="down" drag={0.2} spread={4.5} height={1.5} emit={1} />
          <Burst count={90} origin={[0, 0.2, z]} colors={['#bfefff', '#6fc8ff']} size={[0.12, 0.3]} life={[0.8, 1.6]} speed={[1, 3]} dir="ring" drag={1} spread={3.5} />
          <FlashLight pos={[0, z]} color="#7fd0ff" intensity={50} dur={1.4} y={2} />
        </group>
      );
    }
    case 'summon': {
      const c = fx.color === 'b' ? '#b04dff' : '#5fd8ff';
      return (
        <group>
          <RuneCircle pos={p} color={c} size={1.9} dur={2.4} spin={1.5} />
          <Pillar pos={p} color={c} dur={1.8} />
          <Burst count={120} origin={[p[0], 0.05, p[1]]} colors={[c, '#ffffff']} size={[0.06, 0.18]} life={[0.8, 1.8]} speed={[0.8, 2.4]} dir="swirl" drag={0.4} spread={0.7} emit={1.2} />
          <FlashLight pos={p} color={c} intensity={40} dur={1.8} />
        </group>
      );
    }
    case 'ambush':
      return (
        <group>
          <Burst count={40} origin={[p[0], 0.2, p[1]]} colors={['#8a827a', '#a09888', '#6a645e']} size={[0.6, 1.3]} life={[0.8, 1.5]} speed={[0.6, 1.6]} dir="sphere" drag={2} spread={0.3} additive={false} alpha={0.55} />
          <Burst count={30} origin={[p[0], 0.3, p[1]]} colors={['#ffd27a']} size={[0.05, 0.12]} life={[0.4, 0.9]} speed={[1.5, 3]} gravity={5} />
          <Shockwave pos={p} color="#c8b08a" maxR={1.6} dur={0.6} />
        </group>
      );
    case 'portal': {
      const a = at(fx.from);
      const b = at(fx.to);
      const c = fx.color === 'b' ? '#c04dff' : '#6fe0ff';
      return (
        <group>
          <RuneCircle pos={a} color={c} size={1.5} dur={1.6} spin={-3} />
          <RuneCircle pos={b} color={c} size={1.7} dur={2.1} spin={3} />
          <Pillar pos={a} color={c} dur={0.9} height={4} radius={0.35} />
          <Pillar pos={b} color={c} dur={1.4} delay={0.25} height={5} radius={0.4} />
          <Burst count={90} origin={[a[0], 0.1, a[1]]} colors={[c, '#ffffff']} size={[0.06, 0.16]} life={[0.5, 1.1]} speed={[1, 2.5]} dir="swirl" spread={0.5} emit={0.5} />
          <Burst count={90} origin={[b[0], 0.1, b[1]]} colors={[c, '#ffffff']} size={[0.06, 0.16]} life={[0.5, 1.2]} speed={[1, 3]} dir="sphere" spread={0.3} delay={0.3} />
          <FlashLight pos={b} color={c} intensity={40} dur={1.2} delay={0.25} />
        </group>
      );
    }
    case 'fortify':
      return (
        <group>
          <Shockwave pos={p} color="#ffb35c" maxR={1.4} dur={0.6} y={0.6} />
          <Shockwave pos={p} color="#ffe0a0" maxR={1.0} dur={0.5} delay={0.15} />
          <Burst count={60} origin={[p[0], 0.1, p[1]]} colors={['#ffb35c', '#ffe7b0']} size={[0.06, 0.15]} life={[0.6, 1.2]} speed={[1.5, 3]} dir="up" spread={0.4} />
          <FlashLight pos={p} color="#ffb35c" intensity={25} dur={0.9} />
        </group>
      );
    case 'divine': {
      const z = fx.side === 'b' ? -3.5 : 3.5;
      return (
        <group>
          {[-3.5, -1.5, 0.5, 2.5, -2.5, -0.5, 1.5, 3.5].map((x, i) => (
            <Pillar key={i} pos={[x, z]} color="#ffe08a" height={8} radius={0.3} dur={1.6} delay={i * 0.08} />
          ))}
          <Burst count={160} origin={[0, 6, z]} colors={['#ffe9a0', '#ffffff', '#ffc85a']} size={[0.06, 0.16]} life={[1.2, 2]} speed={[1.5, 3]} dir="down" drag={0.3} spread={4} emit={0.8} />
          <FlashLight pos={[0, z]} color="#ffe08a" intensity={60} dur={1.6} y={2} />
        </group>
      );
    }
    case 'ransom':
      return (
        <group>
          <RuneCircle pos={p} color="#ffd27a" size={1.6} dur={2.4} spin={0.8} />
          <Pillar pos={p} color="#ffe6a0" dur={1.8} height={7} />
          <Burst count={120} origin={[p[0], 0.05, p[1]]} colors={['#ffe08a', '#ffffff', '#ffb347']} size={[0.06, 0.18]} life={[1, 2]} speed={[1, 2.6]} dir="up" spread={0.5} emit={1} />
          <FlashLight pos={p} color="#ffd27a" intensity={40} dur={1.8} />
        </group>
      );
    case 'rally':
      return (
        <group>
          <Burst count={50} origin={[p[0], 0.15, p[1]]} colors={['#c8b08a', '#8a7a66']} size={[0.4, 0.9]} life={[0.6, 1.2]} speed={[0.8, 2]} dir="ring" drag={2} additive={false} alpha={0.45} />
          <Burst count={60} origin={[p[0], 0.3, p[1]]} colors={[col.spark, col.spark2]} size={[0.06, 0.15]} life={[0.5, 1]} speed={[1.5, 3.5]} dir="up" spread={0.3} />
          <Shockwave pos={p} color={col.spark} maxR={1.5} dur={0.6} />
        </group>
      );
    case 'vanish': {
      const c = fx.color === 'b' ? '#c58bff' : '#9feeff';
      return (
        <group>
          <Burst count={80} origin={[p[0], 0.1, p[1]]} colors={[c, '#ffffff']} size={[0.06, 0.18]} life={[0.8, 1.6]} speed={[0.5, 1.5]} dir="up" spread={0.35} height={0.9} />
          <Shockwave pos={p} color={c} maxR={1.2} dur={0.7} />
        </group>
      );
    }
    case 'dust':
      return <Burst count={20} origin={[p[0], 0.05, p[1]]} colors={['#8a7e74']} size={[0.3, 0.6]} life={[0.5, 0.9]} speed={[0.4, 1]} dir="ring" drag={2} additive={false} alpha={0.4} />;
  }
  return null;
}

export function Effects() {
  const fx = useGame((s) => s.fx);
  return (
    <group>
      <FxLights />
      {fx.map((f) => (
        <Effect key={f.id} fx={f} />
      ))}
    </group>
  );
}
